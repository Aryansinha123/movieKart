import { fetchPublicTmdb } from "./tmdb-public-cache.mjs";

export async function tmdbRequest(path) {
  try {
    const res = await fetchPublicTmdb(path);
    if (res.ok) return res;
    return {
      ok: false,
      status: res.status,
      json: async () => ({ error: `Request failed with status code ${res.status}` }),
    };
  } catch (error) {
    console.error("[TMDB] Request failed:", error.message);
    return {
      ok: false,
      status: 500,
      json: async () => ({ error: error.message }),
    };
  }
}

export async function fetchCredits(id) {
  try {
    const isTv = id < 0;
    const realId = Math.abs(id);
    const path = isTv ? `/tv/${realId}/credits` : `/movie/${realId}/credits`;
    const res = await tmdbRequest(path);
    if (!res.ok) return { cast: [] };
    return await res.json();
  } catch (error) {
    return { cast: [] };
  }
}

export function mapTmdbResult(item) {
  if (!item) return item;
  if (item.media_type === "person") return null;

  if (item.media_type === "tv" || (!item.title && item.name)) {
    return {
      ...item,
      id: item.id ? -Math.abs(item.id) : item.id,
      title: item.name || item.title,
      release_date: item.first_air_date || item.release_date,
      media_type: "tv",
    };
  }

  return { ...item, media_type: "movie" };
}

export async function fetchTrendingMovies() {
  const res = await tmdbRequest("/trending/all/week");
  const data = await res.json();
  if (data.results) data.results = data.results.map(mapTmdbResult).filter(Boolean);
  return data;
}

export async function searchMovies(query) {
  const [multiRes, tvRes] = await Promise.all([
    tmdbRequest(`/search/multi?query=${encodeURIComponent(query)}`),
    tmdbRequest(`/search/tv?query=${encodeURIComponent(query)}`)
  ]);

  const multiData = await multiRes.json();
  const tvData = await tvRes.json();

  const results = [];
  const seenIds = new Set();

  if (multiData.results) {
    for (const item of multiData.results) {
      const mapped = mapTmdbResult(item);
      if (mapped) {
        results.push(mapped);
        seenIds.add(mapped.id);
      }
    }
  }

  if (tvData.results) {
    for (const item of tvData.results) {
      // For TV search results, force media_type as 'tv' so mapTmdbResult correctly processes them
      const mapped = mapTmdbResult({ ...item, media_type: "tv" });
      if (mapped && !seenIds.has(mapped.id)) {
        results.push(mapped);
        seenIds.add(mapped.id);
      }
    }
  }

  return { results };
}

export async function searchPeople(query) {
  try {
    const res = await tmdbRequest(`/search/person?query=${encodeURIComponent(query)}`);
    if (!res.ok) return { results: [] };
    return await res.json();
  } catch (error) {
    return { results: [] };
  }
}

export async function fetchPersonCredits(id) {
  try {
    const res = await tmdbRequest(`/person/${id}/combined_credits`);
    if (!res.ok) return { cast: [], crew: [] };
    return await res.json();
  } catch (error) {
    return { cast: [], crew: [] };
  }
}

export async function fetchMovieDetails(id) {
  try {
    const isTv = id < 0;
    const realId = isTv ? -id : id;
    const path = isTv 
      ? `/tv/${realId}?append_to_response=keywords,credits` 
      : `/movie/${realId}?append_to_response=keywords,credits`;
    const res = await tmdbRequest(path);
    if (!res.ok) return null;
    const data = await res.json();
    return mapTmdbResult({ ...data, media_type: isTv ? "tv" : "movie" });
  } catch (error) {
    return null;
  }
}