import { progressForSeries, validSeriesId, validSeason, validEpisode } from "./episode-progress.mjs";

function recordedTime(value) {
  if (!value) return 0;
  const result = new Date(value).getTime();
  return Number.isFinite(result) ? result : 0;
}
function dateEntries(values) {
  return values instanceof Map ? [...values.entries()] : Object.entries(values || {});
}

export function orderSeriesByRecency(ids, lastWatchedAt, historicalMarks = new Map()) {
  const times = new Map();
  for (const [key, value] of dateEntries(lastWatchedAt)) {
    const match = /^tv(\d+)(?:_s\d+)?$/.exec(key);
    if (!match) continue;
    const id = -Number(match[1]);
    if (validSeriesId(id)) times.set(id, Math.max(times.get(id) || 0, recordedTime(value)));
  }
  const recent = id => Math.max(times.get(id) || 0, recordedTime(historicalMarks.get(id)));
  // Stable sort preserves existing order for older records without any timestamp.
  return [...ids].sort((a, b) => recent(b) - recent(a));
}

export function lastWatchedCheckpoint(progress, seriesId, seasons, lastWatchedAt) {
  const bySeason = progressForSeries(progress, seriesId);
  const times = new Map(dateEntries(lastWatchedAt));
  const marks = (Array.isArray(seasons) ? seasons : []).filter(s => validSeason(s.season_number) && validEpisode(s.episode_count) && bySeason[s.season_number] > 0).map(s => ({
    seasonNumber: s.season_number,
    episodeNumber: Math.min(bySeason[s.season_number], s.episode_count),
    timestamp: recordedTime(times.get(`tv${Math.abs(seriesId)}_s${s.season_number}`)),
  }));
  marks.sort((a,b) => b.timestamp - a.timestamp || b.seasonNumber - a.seasonNumber);
  if (!marks.length) return null;
  const { seasonNumber, episodeNumber, timestamp } = marks[0];
  return { seasonNumber, episodeNumber, dated: timestamp > 0 };
}

export function resumeEpisodeHash(season, episode) {
  return validSeason(season) && validEpisode(episode) ? `#episodes-s${season}-e${episode}` : '#episodes';
}

export function parseResumeEpisodeHash(hash) {
  const match = /^#episodes-s(\d+)-e(\d+)$/.exec(hash || '');
  if (!match) return null;
  const seasonNumber = Number(match[1]), episodeNumber = Number(match[2]);
  return validSeason(seasonNumber) && validEpisode(episodeNumber) ? { seasonNumber, episodeNumber } : null;
}

export function startedSeriesIds(progress, excludedIds = [], watchedSeriesIds = []) {
  const entries = progress instanceof Map ? [...progress.entries()] : Object.entries(progress || {});
  const excluded = new Set(excludedIds.map(Number));
  const ids = new Set();
  for (const [key, count] of entries) {
    const match = /^tv(\d+)_s(\d+)$/.exec(key);
    if (!match || !validEpisode(count) || !validSeason(Number(match[2]))) continue;
    const id = -Number(match[1]);
    if (validSeriesId(id) && !excluded.has(id)) ids.add(id);
  }
  for (const id of watchedSeriesIds.map(Number)) {
    if (validSeriesId(id) && !excluded.has(id)) ids.add(id);
  }
  return [...ids];
}

export function continueWatchingProgress(progress, seriesId, seasons, today = new Date().toISOString().slice(0, 10)) {
  if (!Array.isArray(seasons)) return null;
  const bySeason = progressForSeries(progress, seriesId);
  const regular = seasons.filter(s => validSeason(s.season_number) && validEpisode(s.episode_count) &&
    ((bySeason[s.season_number] || 0) > 0 || s.air_date === undefined || (s.air_date && s.air_date <= today)))
    .sort((a, b) => a.season_number - b.season_number);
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
export function legacyWatchedContinuation(progress, seriesId, seasons, watchedAt, today = new Date().toISOString().slice(0, 10)) {
  if (!Array.isArray(seasons) || !watchedAt) return null;
  const marked = new Date(watchedAt);
  if (!Number.isFinite(marked.getTime())) return null;
  const markedDay = marked.toISOString().slice(0, 10);
  const regular = seasons.filter(s => validSeason(s.season_number) && validEpisode(s.episode_count) &&
    typeof s.air_date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s.air_date) && s.air_date <= today)
    .sort((a, b) => a.season_number - b.season_number);
  const prior = regular.filter(s => s.air_date <= markedDay);
  if (!prior.length) return null;
  const lastKnownSeason = Math.max(...prior.map(s => s.season_number));
  const newSeasons = regular.filter(s => s.season_number > lastKnownSeason && s.air_date > markedDay);
  const bySeason = progressForSeries(progress, seriesId);
  const latest = newSeasons.findLastIndex(s => (bySeason[s.season_number] || 0) > 0);
  const next = newSeasons.slice(Math.max(0, latest)).find(s => (bySeason[s.season_number] || 0) < s.episode_count);
  if (!next) return null;
  return {
    seasonNumber: next.season_number,
    episodeNumber: (bySeason[next.season_number] || 0) + 1,
    // A legacy whole-series mark does not establish an exact historical episode count.
    watchedEpisodes: null,
    totalEpisodes: null,
    legacy: true,
  };
}export function resumeSeries(progress, seriesId, seasons, { manualWatched = false, watchedAt = null, today } = {}) {
  const explicit = continueWatchingProgress(progress, seriesId, seasons, today);
  if (!manualWatched) return explicit;

  // A current partial-season checkpoint is authoritative even if the show was
  // previously marked watched in its entirety. A historical mark alone cannot
  // override a user's explicitly recorded episode progress.
  if (explicit && explicit.episodeNumber > 1) return explicit;

  // Otherwise preserve the release-date cutoff for legacy watched entries,
  // rather than treating episodes before their historical mark as unwatched.
  return legacyWatchedContinuation(progress, seriesId, seasons, watchedAt, today);
}
