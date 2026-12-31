export const SEARCH_DEBOUNCE_MS = 350;

export function createSuggestionLoader(fetcher = (...args) => fetch(...args), ttl = 60_000) {
  const cache = new Map();
  const inFlight = new Map();
  return async function load(rawQuery, scope = "all") {
    const query = rawQuery.trim();
    if (query.length < 2) return { movies: [], collections: [], songs: [], users: [] };
    const key = scope + ":" + query.toLowerCase();
    const fullKey = "all:" + query.toLowerCase();
    const hit = cache.get(key) || (scope === "home" && cache.get(fullKey));
    if (hit && hit.expires > Date.now()) return hit.data;
    const pending = inFlight.get(key) || (scope === "home" && inFlight.get(fullKey));
    if (pending) return pending;
    const promise = (async () => {
      const response = await fetcher("/api/search/suggestions?" + new URLSearchParams({ query, scope }));
      if (!response.ok) throw new Error("Search request failed");
      const data = await response.json();
      if (!data.partial) {
        // Keep recent lookups only, rather than growing the cache on long sessions.
        if (cache.size >= 50) cache.delete(cache.keys().next().value);
        cache.set(key, { data, expires: Date.now() + ttl });
      }
      return data;
    })();
    inFlight.set(key, promise);
    try { return await promise; }
    finally { inFlight.delete(key); }
  };
}

export const loadSearchSuggestions = createSuggestionLoader();

export function uniqueCreditCandidates(results, trending) {
  const seen = new Set();
  return [...results.slice(0, 10), ...trending.slice(0, 15)].filter(item => {
    if (!item?.id || !["movie", "tv"].includes(item.media_type)) return false;
    const key = item.media_type + ":" + Math.abs(item.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export async function collectSuggestionResults(request, query, jobs) {
  const result = { movies: [], collections: [], songs: [], users: [], partial: false };
  await Promise.all(jobs.map(async ([key, handler, param, select]) => {
    try {
      const target = new URL(request.url);
      target.search = new URLSearchParams({ [param]: query }).toString();
      const response = await handler(new Request(target, { headers: request.headers }));
      if (!response.ok) throw new Error("Search category failed");
      const items = select(await response.json());
      if (Array.isArray(items)) result[key] = items;
      else result.partial = true;
    } catch {
      result.partial = true;
    }
  }));
  return result;
}