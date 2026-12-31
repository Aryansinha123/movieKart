// TMDB's season endpoint supplies each episode's runtime in minutes.
// Never substitute a series average or invent a duration for unknown episodes.
export function episodeRuntimeLabel(runtime) {
  return Number.isSafeInteger(runtime) && runtime > 0 ? `${runtime} min` : null;
}
