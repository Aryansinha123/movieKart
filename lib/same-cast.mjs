/**
 * Keep actor recommendations aligned with TMDB's billing order and MovieKart's
 * signed title IDs (movies positive, TV series negative).
 */
export function selectTopActors(cast) {
  const actors = [];
  const seen = new Set();
  if (!Array.isArray(cast)) return actors;

  for (const actor of cast) {
    const id = Number(actor?.id);
    if (!Number.isSafeInteger(id) || id <= 0 ||
        typeof actor?.name !== "string" || !actor.name.trim() || seen.has(id)) continue;
    seen.add(id);
    actors.push(actor);
    if (actors.length === 3) break;
  }
  return actors;
}

export function buildSameCastGroups(topActors, actorsResList, candidates, mapTmdbResult, currentMovieId) {
  const currentId = Number(currentMovieId);

  return topActors.map((actor, index) => {
    // Combined credits use raw positive IDs for both media types; normalize
    // exactly as the recommendation candidate pool does before comparing.
    const matchingIds = new Set();
    const credits = actorsResList[index]?.cast;
    for (const credit of Array.isArray(credits) ? credits : []) {
      const mapped = mapTmdbResult(credit);
      const id = Number(mapped?.id);
      if (Number.isSafeInteger(id) && id !== 0 && id !== currentId) matchingIds.add(id);
    }

    const seenIds = new Set();
    const movies = candidates
      .filter(candidate => {
        const id = Number(candidate?.id);
        if (!matchingIds.has(id) || seenIds.has(id)) return false;
        seenIds.add(id);
        return true;
      })
      .sort((a, b) => b.recommendationScore - a.recommendationScore)
      .slice(0, 10);

    return {
      actor: { id: actor.id, name: actor.name, profile_path: actor.profile_path },
      movies,
    };
  }).filter(group => group.movies.length > 0);
}
