/** IDs are positive for movies and negative for TV. Never merge the two. */
export function normalizeMovieId(value) {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (typeof value === "string" && !value.trim()) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id !== 0 ? id : null;
}

function normalizedIds(ids) {
  return (Array.isArray(ids) ? ids : [])
    .map(normalizeMovieId)
    .filter((id) => id !== null);
}

export function missingActivityMovieIds(activities, movieMap) {
  return [...new Set(normalizedIds((activities || []).map((a) => a?.movieId)))]
    .filter((id) => movieMap[id] === undefined);
}

export async function fetchMovieBatchMap(ids, { fetcher = globalThis.fetch, signal } = {}) {
  const requested = [...new Set(normalizedIds(ids))];
  const movieMap = Object.fromEntries(requested.map((id) => [id, null]));
  if (!requested.length) return movieMap;

  try {
    const response = await fetcher("/api/movies/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids: requested }),
      signal,
    });
    if (!response.ok) return movieMap;
    const data = await response.json();
    if (data?.success && Array.isArray(data.movies)) {
      for (const movie of data.movies) {
        const id = normalizeMovieId(movie?.id);
        if (id !== null && Object.hasOwn(movieMap, id)) movieMap[id] = movie;
      }
    }
    return movieMap;
  } catch (error) {
    if (signal?.aborted || error?.name === "AbortError") throw error;
    return movieMap;
  }
}

/** Reuse duplicate lookups while retaining the batch endpoint's original result order. */
export async function fetchMovieDetailsBatch(ids, loadDetail, chunkSize = 50) {
  const requested = normalizedIds(ids);
  const unique = [...new Set(requested)];
  const results = new Map();

  for (let i = 0; i < unique.length; i += chunkSize) {
    await Promise.all(unique.slice(i, i + chunkSize).map(async (id) => {
      try {
        results.set(id, await loadDetail(String(id)));
      } catch {
        results.set(id, null);
      }
    }));
  }

  return requested.map((id) => results.get(id)).filter(Boolean);
}
