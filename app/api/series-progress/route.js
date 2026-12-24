import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import { getUserFromToken } from "@/lib/getUser";
import { validSeriesId, validSeason, validEpisode, progressKey, progressForSeries, previousSeasonUpdates } from "@/lib/episode-progress.mjs";

const fail = (message, status) => NextResponse.json({ success: false, message }, { status });

function result(user, seriesId) {
  if (!user) return fail("Account not found.", 404);
  return NextResponse.json({ success: true, progress: progressForSeries(user.seriesEpisodeProgress, seriesId) },
    { headers: { "Cache-Control": "private, no-store" } });
}

async function tmdb(path) {
  if (!process.env.TMDB_API_KEY) throw new Error("Series metadata unavailable.");
  const response = await fetch(`https://api.themoviedb.org/3/tv/${path}`, {
    headers: { Authorization: `Bearer ${process.env.TMDB_API_KEY}`, accept: "application/json" },
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(10000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Series metadata unavailable.");
  return response.json();
}

export async function GET(req) {
  const account = getUserFromToken(req);
  if (!account) return fail("Please log in.", 401);
  const seriesId = Number(new URL(req.url).searchParams.get("seriesId"));
  if (!validSeriesId(seriesId)) return fail("A TV series ID is required.", 400);
  try {
    await connectDB();
    return result(await User.findById(account.id).select("seriesEpisodeProgress").lean(), seriesId);
  } catch {
    return fail("Could not load episode progress.", 500);
  }
}

export async function POST(req) {
  const account = getUserFromToken(req);
  if (!account) return fail("Please log in.", 401);
  const body = await req.json().catch(() => null);
  const { seriesId, seasonNumber, episodeNumber, action } = body || {};
  if (!validSeriesId(seriesId) || !validSeason(seasonNumber) ||
      !["mark", "undo", "previous_seasons"].includes(action) ||
      (action !== "previous_seasons" && !validEpisode(episodeNumber))) {
    return fail("Invalid series progress request.", 400);
  }
  try {
    await connectDB();
    let update;
    let filter = { _id: account.id };
    if (action === "previous_seasons") {
      const show = await tmdb(Math.abs(seriesId));
      const fields = previousSeasonUpdates(seriesId, seasonNumber, show?.seasons);
      if (!fields) return fail("Season not found.", 404);
      if (!Object.keys(fields).length) {
        return result(await User.findById(account.id).select("seriesEpisodeProgress").lean(), seriesId);
      }
      update = { $max: fields };
    } else {
      const season = await tmdb(`${Math.abs(seriesId)}/season/${seasonNumber}`);
      if (!season?.episodes?.some(ep => ep.episode_number === episodeNumber)) {
        return fail("Episode not found.", 404);
      }
      const field = `seriesEpisodeProgress.${progressKey(seriesId, seasonNumber)}`;
      if (action === "mark") {
        update = { $max: { [field]: episodeNumber } };
      } else {
        // Only undo existing progress; never create progress while unmarking.
        filter = { ...filter, [field]: { $exists: true } };
        update = { $min: { [field]: episodeNumber - 1 } };
      }
    }
    const user = await User.findOneAndUpdate(filter, update, { new: true, runValidators: true })
      .select("seriesEpisodeProgress").lean();
    if (!user && action === "undo") {
      return result(await User.findById(account.id).select("seriesEpisodeProgress").lean(), seriesId);
    }
    return result(user, seriesId);
  } catch {
    return fail("Could not save episode progress. Please try again.", 500);
  }
}
