export function validSeriesId(id) {
  return Number.isSafeInteger(id) && id < 0;
}

export function validSeason(n) {
  return Number.isSafeInteger(n) && n > 0 && n <= 10000;
}

export function validEpisode(n) {
  return Number.isSafeInteger(n) && n > 0 && n <= 100000;
}

export function progressKey(seriesId, seasonNumber) {
  if (!validSeriesId(seriesId) || !validSeason(seasonNumber)) throw new Error("Invalid series or season");
  return `tv${Math.abs(seriesId)}_s${seasonNumber}`;
}

export function progressForSeries(progress, seriesId) {
  const prefix = `tv${Math.abs(seriesId)}_s`;
  const entries = progress instanceof Map ? [...progress.entries()] : Object.entries(progress || {});
  return Object.fromEntries(entries.filter(([key, value]) =>
    key.startsWith(prefix) && validSeason(Number(key.slice(prefix.length))) &&
    Number.isSafeInteger(value) && value >= 0
  ).map(([key, value]) => [key.slice(prefix.length), value]));
}

export function previousSeasonUpdates(seriesId, currentSeason, seasons) {
  if (!Array.isArray(seasons) || !seasons.some(s => s.season_number === currentSeason)) return null;
  return Object.fromEntries(seasons.filter(s => validSeason(s.season_number) &&
    s.season_number < currentSeason && validEpisode(s.episode_count))
    .map(s => [`seriesEpisodeProgress.${progressKey(seriesId, s.season_number)}`, s.episode_count]));
}

// A show's last regular season determines whole-series completion; specials do not.
export function isSeriesFinalEpisode(seasons, seasonNumber, episodeNumber) {
  if (!Array.isArray(seasons) || !validSeason(seasonNumber) || !validEpisode(episodeNumber)) return false;
  const last = seasons.filter(s => validSeason(s.season_number) && validEpisode(s.episode_count))
    .reduce((latest, season) => !latest || season.season_number > latest.season_number ? season : latest, null);
  return Boolean(last && last.season_number === seasonNumber && last.episode_count === episodeNumber);
}
