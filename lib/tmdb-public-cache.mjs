/**
 * Public TMDB metadata only. Never put account/session/user-specific requests here.
 * Next's patched fetch provides the persistent, revalidated Data Cache; the
 * process-local map only joins concurrent identical requests until completion.
 */
const BASE_URL = "https://api.themoviedb.org/3";
const PUBLIC_PATH = /^\/(?:movie|tv|person|trending|search|discover|collection|genre)(?:\/|$)/;
const PRIVATE_PATH = /\/(?:account_states|rating|watchlist|favorite)(?:\/|$)/;

export function publicTmdbRevalidateSeconds(path) {
  const [pathname, query = ""] = path.split("?");
  if (!PUBLIC_PATH.test(pathname) || PRIVATE_PATH.test(pathname) || !/^\/[a-zA-Z0-9_/-]+$/.test(pathname) || pathname.includes("//")) {
    throw new Error("Only public TMDB metadata can be cached");
  }
  const params = new URLSearchParams(query);
  for (const key of params.keys()) {
    if (["session_id", "guest_session_id", "api_key", "access_token"].includes(key.toLowerCase())) {
      throw new Error("User-specific TMDB requests cannot be cached");
    }
  }
  const appended = params.get("append_to_response")?.split(",") || [];
  if (appended.some((part) => PRIVATE_PATH.test("/" + part.trim().toLowerCase()))) {
    throw new Error("User-specific TMDB requests cannot be cached");
  }

  // Rapidly changing lists, release trackers, and query results stay fresh.
  if (/^\/(?:search|trending|discover)\//.test(pathname)) return 600;
  if (/^\/(?:movie|tv)\/(?:popular|top_rated|upcoming|now_playing|airing_today|on_the_air)(?:\/|$)/.test(pathname)) return 600;
  if (/^\/(?:movie|tv)\/\d+$/.test(pathname) && !appended.length) return 600;
  if (/^\/collection\/\d+$/.test(pathname)) return 600;
  // Cast and historical filmographies change less frequently.
  if (/\/(?:credits|combined_credits|aggregate_credits)$/.test(pathname)) return 86400;
  return 3600;
}

function asResponse(snapshot) {
  return {
    ok: snapshot.status >= 200 && snapshot.status < 300,
    status: snapshot.status,
    text: async () => snapshot.body,
    json: async () => JSON.parse(snapshot.body),
  };
}

export function createPublicTmdbFetcher({
  fetchImpl = (...args) => fetch(...args),
  getApiKey = () => process.env.TMDB_API_KEY,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const pending = new Map();

  return async function fetchPublicTmdb(path, { retries = 1, timeoutMs = 5000 } = {}) {
    const revalidate = publicTmdbRevalidateSeconds(path);
    const apiKey = getApiKey();
    if (!apiKey) throw new Error("TMDB_API_KEY is missing");

    const url = new URL(BASE_URL + path);
    // Equivalent query order should reuse the same Data Cache entry.
    url.searchParams.sort();
    const headers = { accept: "application/json" };
    if (apiKey.includes(".") && apiKey.length > 50) {
      headers.Authorization = `Bearer ${apiKey}`;
    } else {
      url.searchParams.set("api_key", apiKey);
    }
    const key = JSON.stringify([url.pathname, url.search, apiKey]);
    const existing = pending.get(key);
    if (existing) return asResponse(await existing);

    const request = (async () => {
      for (let attempt = 0; ; attempt++) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const res = await fetchImpl(url.toString(), {
            method: "GET",
            headers,
            next: { revalidate },
            signal: controller.signal,
          });
          const body = await res.text();
          if (res.status === 429 && attempt < retries) {
            // Respect rate-limit retry delay, within the request budget.
            const delay = Number.parseInt(res.headers.get("retry-after"), 10) || 1;
            await sleep(Math.min(5, Math.max(1, delay)) * 1000);
            continue;
          }
          return { status: res.status, body };
        } catch (error) {
          if (attempt >= retries) throw error;
          await sleep(250 * 2 ** attempt);
        } finally {
          clearTimeout(timer);
        }
      }
    })();
    pending.set(key, request);
    try {
      return asResponse(await request);
    } finally {
      // Errors and unsuccessful responses must never poison the pending map.
      if (pending.get(key) === request) pending.delete(key);
    }
  };
}

export const fetchPublicTmdb = createPublicTmdbFetcher();

// Only use these options for successful public API responses, not for errors
// or for endpoints returning a signed-in user's data.
export const PUBLIC_TMDB_RESPONSE_OPTIONS = Object.freeze({
  headers: Object.freeze({
    "Cache-Control": "public, max-age=60, s-maxage=120, stale-while-revalidate=60",
  }),
});
