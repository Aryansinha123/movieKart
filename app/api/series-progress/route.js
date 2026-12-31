import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import User from "@/models/User";
import Activity from "@/models/Activity";
import { syncUserReleaseTracking } from "@/lib/releaseTracker";
import { getUserFromToken } from "@/lib/getUser";
import { validSeriesId, validSeason, validEpisode, progressKey, progressForSeries, previousSeasonUpdates, isSeriesFinalEpisode } from "@/lib/episode-progress.mjs";

const fail = (message, status) => NextResponse.json({ success: false, message }, { status });

function result(user, seriesId, flags = {}) {
  if (!user) return fail("Account not found.", 404);
  return NextResponse.json({ success: true, progress: progressForSeries(user.seriesEpisodeProgress, seriesId), ...flags },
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
    let finalEpisode = false;
    let finalEpisodeNumber = null;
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
      const lastEpisode = Math.max(...season.episodes.map(ep => ep.episode_number));
      // Only an end-of-season mark (or an undo) can change series completion.
      if (action === "undo" || episodeNumber === lastEpisode) {
        const show = await tmdb(Math.abs(seriesId));
        finalEpisode = isSeriesFinalEpisode(show?.seasons, seasonNumber, lastEpisode);
        finalEpisodeNumber = lastEpisode;
      }
      const field = `seriesEpisodeProgress.${progressKey(seriesId, seasonNumber)}`;
      if (action === "mark") {
        update = { $max: { [field]: episodeNumber,
          [`seriesLastWatchedAt.${progressKey(seriesId, seasonNumber)}`]: new Date() } };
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
    if (!user) return result(user, seriesId);
    const flags = {};
    if (finalEpisode) {
      const field = `seriesEpisodeProgress.${progressKey(seriesId, seasonNumber)}`;
      if (action === "mark" && episodeNumber === finalEpisodeNumber) {
        const markedUser = await User.findOneAndUpdate(
          { _id: account.id, [field]: { $gte: finalEpisodeNumber }, watchedMovies: { $ne: seriesId } },
          { $addToSet: { watchedMovies: seriesId, autoWatchedSeries: seriesId }, $pull: { watchlist: seriesId } },
          { new: true }
        ).select("username avatar").lean();
        if (markedUser) {
          flags.autoMarkedWatched = true;
          // Same account state and activity as the ordinary Watched button.
          try {
            await Activity.create({ userId: markedUser._id, username: markedUser.username,
              userAvatar: markedUser.avatar || "", type: "watched_add", movieId: seriesId, meta: {} });
          } catch (error) { console.error("Series completion activity failed", error); }
          await syncUserReleaseTracking(markedUser._id);
        }
      } else if (action === "undo") {
        const unmarkedUser = await User.findOneAndUpdate(
          { _id: account.id, autoWatchedSeries: seriesId, [field]: { $lt: finalEpisodeNumber } },
          { $pull: { watchedMovies: seriesId, autoWatchedSeries: seriesId } },
          { new: true }
        ).select("_id").lean();
        if (unmarkedUser) {
          flags.autoUnmarkedWatched = true;
          await syncUserReleaseTracking(unmarkedUser._id);
        }
      }
    }
    return result(user, seriesId, flags);
  } catch {
    return fail("Could not save episode progress. Please try again.", 500);
  }
}
