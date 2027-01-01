import { getMovieUrl, parseMovieSlug, slugify } from "../utils/slugify.js";
import { fetchPublicTmdb } from "./tmdb-public-cache.mjs";

// The sitemap is a bounded, public catalog, not a crawl of every TMDB title.
// Global popularity, all-time vote counts, and top-rated lists give both recent
// releases and evergreen titles a chance to be discovered without per-item API calls.
const TYPES = ["movie", "tv"];
const PAGE_COUNTS = { popular: 5, mostVoted: 5, topRated: 2 };
const MAX_CONCURRENT_REQUESTS = 6;
const REQUEST_OPTIONS = { retries: 0, timeoutMs: 3500 };

// Public editorial examples already identified in the project SEO brief, plus
// The Vampire Diaries. Verify metadata via TMDB, rather than inventing title URLs.
const EVERGREEN_IDS = {
  movie: [299534, 157336, 1726],
  tv: [18165, 63174, 66732, 1396],
};

export function toSeoCatalogItem(item, mediaType) {
  if (!item || item.adult || !TYPES.includes(mediaType)) return null;
  const title = (mediaType === "tv" ? item.name : item.title)?.trim();
  if (!title || !Number.isSafeInteger(item.id) || item.id <= 0) return null;
  const id = mediaType === "tv" ? -item.id : item.id;
  const href = getMovieUrl(id, title);
  const parsedId = parseMovieSlug(href.slice("/movie/".length)).id;
  if (parsedId !== id) return null;
  return {
    id, title, mediaType, href,
    year: (mediaType === "tv" ? item.first_air_date : item.release_date)?.slice(0, 4) || "",
    overview: typeof item.overview === "string" ? item.overview : "",
  };
}

export function seoCatalogRequests(mediaTypes = TYPES) {
  return mediaTypes.flatMap((type) => [
    { type, path: `/trending/${type}/week` },
    ...Array.from({ length: PAGE_COUNTS.popular }, (_, i) => ({ type, path: `/${type}/popular?page=${i + 1}` })),
    ...Array.from({ length: PAGE_COUNTS.mostVoted }, (_, i) => ({ type, path: `/discover/${type}?include_adult=false&sort_by=vote_count.desc&page=${i + 1}` })),
    ...Array.from({ length: PAGE_COUNTS.topRated }, (_, i) => ({ type, path: `/${type}/top_rated?page=${i + 1}` })),
    ...(EVERGREEN_IDS[type] || []).map((id) => ({ type, path: `/${type}/${id}`, detail: true })),
  ]);
}

export async function loadSeoCatalog({ fetcher = fetchPublicTmdb, mediaTypes = TYPES, concurrency = MAX_CONCURRENT_REQUESTS } = {}) {
  const requests = seoCatalogRequests(mediaTypes);
  const results = new Array(requests.length);
  let next = 0;
  async function worker() {
    while (next < requests.length) {
      const index = next++;
      const request = requests[index];
      try {
        const response = await fetcher(request.path, REQUEST_OPTIONS);
        if (!response.ok) continue;
        const payload = await response.json();
        const items = request.detail ? [payload] : Array.isArray(payload?.results) ? payload.results : [];
        results[index] = items.map((item) => toSeoCatalogItem(item, request.type)).filter(Boolean);
      } catch {
        // Partial upstream failure must not put invalid URLs in the sitemap.
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(requests.length, Math.max(1, concurrency)) }, worker));
  const unique = new Map();
  for (const item of results.flatMap((group) => group || [])) {
    if (!unique.has(item.id)) unique.set(item.id, item);
  }
  return [...unique.values()];
}

export async function resolveLegacyTitleSlug(slug, fetcher = fetchPublicTmdb) {
  // Previous sitemaps emitted title-only slugs. Redirect only a unique exact
  // movie/TV match; ambiguous titles stay unresolved instead of guessing.
  if (!/^[a-z0-9][a-z0-9-]{0,159}$/.test(slug)) return null;
  const response = await fetcher(`/search/multi?query=${encodeURIComponent(slug.replace(/-/g, " "))}&include_adult=false`);
  if (!response.ok) throw new Error(`TMDB title lookup failed (${response.status})`);
  const data = await response.json();
  const matches = new Map();
  for (const raw of (Array.isArray(data.results) ? data.results : [])) {
    const item = toSeoCatalogItem(raw, raw.media_type);
    if (item && slugify(item.title) === slug) matches.set(item.id, item);
  }
  return matches.size === 1 ? [...matches.keys()][0] : null;
}

export function titleDescription(movie) {
  const title = movie.title;
  const overview = typeof movie.overview === "string" ? movie.overview.replace(/\s+/g, " ").trim() : "";
  const features = movie.media_type === "tv"
    ? `${title}: explore seasons, episodes, cast, trailers and reviews on MovieKart.`
    : `${title}: explore cast, trailers, reviews and where to watch on MovieKart.`;
  if (!overview) return features;
  const prefix = `${title} — `;
  const maxOverviewLength = Math.max(50, 155 - prefix.length);
  const shortened = overview.length <= maxOverviewLength ? overview : `${overview.slice(0, maxOverviewLength - 1).replace(/\s+\S*$/, "")}…`;
  return `${prefix}${shortened}`;
}

export function movieSeoMetadata(movie, siteUrl, siteName, defaultOgImage) {
  const year = movie.release_date?.slice(0, 4);
  const label = `${movie.title}${year ? ` (${year})` : ""}${movie.media_type === "tv" ? " – TV Series" : ""}`;
  const description = titleDescription(movie);
  const pageUrl = `${siteUrl}${getMovieUrl(movie.id, movie.title)}`;
  // A real backdrop is more reliable than generating an image on every share.
  const image = movie.backdrop_path ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
    : movie.poster_path ? `https://image.tmdb.org/t/p/w780${movie.poster_path}`
    : `${siteUrl}${defaultOgImage}`;
  return {
    title: label, // Inherit the root template exactly once.
    description,
    alternates: { canonical: pageUrl },
    robots: { index: !movie.adult, follow: !movie.adult },
    openGraph: {
      type: movie.media_type === "tv" ? "video.tv_show" : "video.movie",
      title: `${label} | ${siteName}`, description, url: pageUrl, siteName,
      images: [{ url: image, alt: `${movie.title} artwork` }],
      ...(movie.release_date ? { releaseDate: movie.release_date } : {}),
    },
    twitter: { card: "summary_large_image", title: `${label} | ${siteName}`, description, images: [image] },
  };
}

export function movieStructuredData(movie, credits, siteUrl) {
  const isTv = movie.media_type === "tv";
  const pageUrl = `${siteUrl}${getMovieUrl(movie.id, movie.title)}`;
  const person = (value) => ({ "@type": "Person", name: value.name });
  const cast = (Array.isArray(credits?.cast) ? credits.cast : []).filter((item) => item?.name);
  const directors = (Array.isArray(credits?.crew) ? credits.crew : []).filter((item) => item?.job === "Director" && item.name);
  const creators = (Array.isArray(movie.created_by) ? movie.created_by : []).filter((item) => item?.name);
  return {
    "@context": "https://schema.org",
    "@type": isTv ? "TVSeries" : "Movie",
    "@id": `${pageUrl}#title`,
    url: pageUrl,
    name: movie.title,
    ...(movie.overview ? { description: movie.overview } : {}),
    ...(movie.release_date ? { datePublished: movie.release_date } : {}),
    ...(movie.genres?.length ? { genre: movie.genres.map((g) => g.name) } : {}),
    ...(movie.poster_path ? { image: `https://image.tmdb.org/t/p/w780${movie.poster_path}` } : {}),
    ...(cast.length ? { actor: cast.slice(0, 12).map(person) } : {}),
    ...(isTv && creators.length ? { creator: creators.map(person) } : {}),
    ...(!isTv && directors.length ? { director: directors.map(person) } : {}),
    ...(isTv && Number.isInteger(movie.number_of_seasons) ? { numberOfSeasons: movie.number_of_seasons } : {}),
    ...(isTv && Number.isInteger(movie.number_of_episodes) ? { numberOfEpisodes: movie.number_of_episodes } : {}),
    ...(!isTv && movie.runtime > 0 ? { duration: `PT${movie.runtime}M` } : {}),
    // The displayed TMDB score is not a MovieKart-authored aggregate review;
    // do not present third-party ratings as our own structured review markup.
  };
}
