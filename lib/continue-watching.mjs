import { progressForSeries, validSeriesId, validSeason, validEpisode } from "./episode-progress.mjs";

export function startedSeriesIds(progress, excludedIds = []) {
  const entries = progress instanceof Map ? [...progress.entries()] : Object.entries(progress || {});
  const excluded = new Set(excludedIds.map(Number));
  const ids = new Set();
  for (const [key, count] of entries) {
    const match = /^tv(\d+)_s(\d+)$/.exec(key);
    if (!match || !validEpisode(count) || !validSeason(Number(match[2]))) continue;
    const id = -Number(match[1]);
    if (validSeriesId(id) && !excluded.has(id)) ids.add(id);
  }
  return [...ids];
}

export function continueWatchingProgress(progress, seriesId, seasons) {
  if (!Array.isArray(seasons)) return null;
  const regular = seasons.filter(s => validSeason(s.season_number) && validEpisode(s.episode_count))
    .sort((a, b) => a.season_number - b.season_number);
  const bySeason = progressForSeries(progress, seriesId);
  const totalEpisodes = regular.reduce((sum, s) => sum + s.episode_count, 0);
  const watchedEpisodes = regular.reduce((sum, s) =>
    sum + Math.min(s.episode_count, bySeason[s.season_number] || 0), 0);
  if (!watchedEpisodes || watchedEpisodes >= totalEpisodes) return null;

  // Resume after the latest regular-season checkpoint, even if the user skipped earlier seasons.
  const latest = regular.findLastIndex(s => (bySeason[s.season_number] || 0) > 0);
  const next = regular.slice(latest).find(s => (bySeason[s.season_number] || 0) < s.episode_count);
  if (!next) return null;
  return {
    seasonNumber: next.season_number,
    episodeNumber: (bySeason[next.season_number] || 0) + 1,
    watchedEpisodes,
    totalEpisodes,
  };
}