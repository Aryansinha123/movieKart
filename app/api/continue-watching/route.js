import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getUserFromToken } from "@/lib/getUser";
import { tmdbRequest, mapTmdbResult } from "@/lib/tmdb";
import User from "@/models/User";
import Activity from "@/models/Activity";
import { startedSeriesIds, resumeSeries, orderSeriesByRecency, lastWatchedCheckpoint } from "@/lib/continue-watching.mjs";

const respond = (body, status = 200) => NextResponse.json(body, {
  status,
  headers: { "Cache-Control": "private, no-store" },
});

export async function GET(req) {
  const account = getUserFromToken(req);
  if (!account) return respond({ success: false, message: "Please log in." }, 401);
  try {
    await connectDB();
    const user = await User.findById(account.id)
      .select("seriesEpisodeProgress seriesLastWatchedAt watchedMovies autoWatchedSeries notInterested").lean();
    if (!user) return respond({ success: false, message: "Account not found." }, 404);
    const progress = user.seriesEpisodeProgress;
    const watched = new Set((user.watchedMovies || []).filter(id => Number.isSafeInteger(id) && id < 0));
    const autoWatched = new Set(user.autoWatchedSeries || []);
    const candidates = startedSeriesIds(
      progress,
      (user.notInterested || []).map(entry => entry.movieId),
      [...watched],
    );
    // The release tracker's baseline evolves automatically; it cannot establish what the user watched.
    // Instead use the latest explicit whole-series mark as a historical cutoff for legacy entries.
    const historicallyMarkedIds = candidates.filter(id => watched.has(id));
    const marks = historicallyMarkedIds.length ? await Activity.aggregate([
      { $match: { userId: user._id, type: "watched_add", movieId: { $in: historicallyMarkedIds } } },
      { $group: { _id: "$movieId", watchedAt: { $max: "$createdAt" } } },
    ]) : [];
    const markedAt = new Map(marks.map(mark => [mark._id, mark.watchedAt]));
    const ids = orderSeriesByRecency(candidates, user.seriesLastWatchedAt, markedAt);
    const items = [];
    for (let i = 0; i < ids.length && items.length < 12; i += 5) {
      const batch = await Promise.all(ids.slice(i, i + 5).map(async seriesId => {
        const response = await tmdbRequest(`/tv/${Math.abs(seriesId)}`);
        if (!response.ok) return null;
        const series = await response.json();
        const checkpoint = resumeSeries(progress, seriesId, series.seasons, {
          manualWatched: watched.has(seriesId) && !autoWatched.has(seriesId),
          watchedAt: markedAt.get(seriesId),
        });
        if (!checkpoint) return null;
        const mapped = mapTmdbResult({ ...series, media_type: "tv" });
        return {
          id: mapped.id,
          title: mapped.title,
          poster_path: mapped.poster_path,
          backdrop_path: mapped.backdrop_path,
          ...checkpoint,
          lastWatched: lastWatchedCheckpoint(progress, seriesId, series.seasons, user.seriesLastWatchedAt),
        };
      }));
      items.push(...batch.filter(Boolean));
    }
    return respond({ success: true, items: items.slice(0, 12) });
  } catch (error) {
    console.error("Could not load continue watching", error);
    return respond({ success: false, message: "Could not load continue watching." }, 500);
  }
}