import test from "node:test";
import assert from "node:assert/strict";
import { getMovieUrl, parseMovieSlug } from "../utils/slugify.js";
import { loadSeoCatalog, movieSeoMetadata, movieStructuredData, resolveLegacyTitleSlug, seoCatalogRequests, toSeoCatalogItem } from "../lib/movie-seo.mjs";
import { PRIVATE_SEO_PATHS, isPrivateSeoPath } from "../lib/seo-privacy.mjs";

const SITE = "https://moviekart.vercel.app";
const show = { id: 18165, name: "The Vampire Diaries", first_air_date: "2009-09-10" };
const movie = { id: 18165, title: "Another Movie", release_date: "2011-01-01" };

test("canonical URL round trips signed TV identifiers and bare IDs", () => {
  assert.equal(getMovieUrl(-18165, show.name), "/movie/the-vampire-diaries--18165");
  assert.deepEqual(parseMovieSlug("the-vampire-diaries--18165"), { id: -18165, titleSlug: "the-vampire-diaries" });
  assert.deepEqual(parseMovieSlug("-18165"), { id: -18165, titleSlug: "" });
  assert.equal(parseMovieSlug("interstellar-157336").id, 157336);
  assert.equal(parseMovieSlug("0").id, null);
  assert.equal(parseMovieSlug("title-9007199254740992").id, null);
  const unicode = toSeoCatalogItem({ id: 18165, name: "東京" }, "tv");
  assert.equal(unicode.href, "/movie/-18165");
});

test("catalog covers evergreen and trending movie/TV lists without per-title list hydration", () => {
  const requests = seoCatalogRequests();
  assert.equal(requests.length, 33);
  assert.ok(requests.some(({ path }) => path === "/tv/18165"));
  assert.ok(requests.some(({ path }) => path === "/movie/157336"));
  assert.ok(requests.some(({ path }) => path.includes("/discover/tv?") && path.includes("vote_count.desc") && path.includes("page=5")));
  assert.ok(requests.every(({ path }) => !path.includes("session_id") && !path.includes("account")));
});

test("bounded catalog deduplicates titles, retains movie/TV collision and survives partial failure", async () => {
  let peak = 0, active = 0;
  const requested = [];
  const catalog = await loadSeoCatalog({ concurrency: 3, fetcher: async (path, options) => {
    assert.deepEqual(options, { retries: 0, timeoutMs: 3500 });
    requested.push(path);
    active++; peak = Math.max(active, peak);
    await new Promise(resolve => setTimeout(resolve, 2));
    active--;
    if (path.startsWith("/trending/")) throw new Error("upstream outage");
    const tv = path.includes("/tv/") || path.includes("/tv?");
    const item = tv ? show : movie;
    return { ok: true, json: async () => /\/\d+$/.test(path) ? item : { results: [item, { ...item, adult: true, id: 88 }, { ...item, id: 0 }] } };
  }});
  assert.equal(requested.length, 33);
  assert.ok(peak <= 3);
  assert.deepEqual(new Set(catalog.map(item => item.id)), new Set([18165, -18165]));
  assert.equal(catalog.find(item => item.id < 0).href, "/movie/the-vampire-diaries--18165");
});

test("legacy title-only URL resolves unique exact title but not two different works", async () => {
  const unique = async () => ({ ok: true, json: async () => ({ results: [{ ...show, media_type: "tv" }, { name: "Vampire Diaries Cast", id: 132, media_type: "person" }] }) });
  assert.equal(await resolveLegacyTitleSlug("the-vampire-diaries", unique), -18165);
  const ambiguous = async () => ({ ok: true, json: async () => ({ results: [{ ...show, media_type: "tv" }, { ...movie, title: show.name, media_type: "movie" }] }) });
  assert.equal(await resolveLegacyTitleSlug("the-vampire-diaries", ambiguous), null);
  assert.equal(await resolveLegacyTitleSlug("invalid/<script>", unique), null);
  await assert.rejects(resolveLegacyTitleSlug("the-vampire-diaries", async () => ({ ok: false, status: 503 })), /503/);
});

test("complete list outage never invents catalog entries or breaks sitemap generation", async () => {
  assert.deepEqual(await loadSeoCatalog({ fetcher: async () => ({ ok: false, status: 503 }) }), []);
});

test("unique TV metadata and structured data agree on canonical URL and facts", () => {
  const item = { ...show, id: -18165, title: show.name, media_type: "tv", release_date: show.first_air_date, overview: "Elena and the Salvatore brothers navigate life in Mystic Falls.", number_of_seasons: 8, number_of_episodes: 171, poster_path: "/poster.jpg", created_by: [{ name: "Kevin Williamson" }], vote_average: 8.3 };
  const meta = movieSeoMetadata(item, SITE, "MovieKart", "/og-image.png");
  assert.equal(meta.title, "The Vampire Diaries (2009) – TV Series");
  assert.match(meta.description, /Mystic Falls/);
  assert.equal(meta.alternates.canonical, `${SITE}/movie/the-vampire-diaries--18165`);
  assert.equal(meta.openGraph.url, meta.alternates.canonical);
  assert.equal(meta.openGraph.title, `${meta.title} | MovieKart`);
  assert.equal(meta.openGraph.type, "video.tv_show");
  assert.equal(meta.robots.index, true);
  const schema = movieStructuredData(item, { cast: [{ name: "Nina Dobrev" }] }, SITE);
  assert.equal(schema["@type"], "TVSeries");
  assert.equal(schema.url, meta.alternates.canonical);
  assert.equal(schema.numberOfSeasons, 8);
  assert.equal(schema.actor[0].name, "Nina Dobrev");
  assert.equal(schema.creator[0].name, "Kevin Williamson");
  assert.equal(schema.aggregateRating, undefined);
});

test("movie metadata uses one site title, real description and correct type", () => {
  const item = { id: 157336, title: "Interstellar", release_date: "2014-11-05", runtime: 169, media_type: "movie" };
  const meta = movieSeoMetadata(item, SITE, "MovieKart", "/og-image.png");
  assert.equal(meta.title, "Interstellar (2014)");
  assert.equal(meta.alternates.canonical, `${SITE}/movie/interstellar-157336`);
  assert.equal(meta.openGraph.type, "video.movie");
  assert.equal(movieStructuredData(item, {}, SITE).duration, "PT169M");
  assert.equal(movieSeoMetadata({ ...item, adult: true }, SITE, "MovieKart", "/og-image.png").robots.index, false);
});

test("private and token-share paths receive noindex while public titles are unaffected", () => {
  for (const prefix of PRIVATE_SEO_PATHS) {
    assert.equal(isPrivateSeoPath(prefix), true);
    assert.equal(isPrivateSeoPath(`${prefix}/example`), true);
  }
  for (const path of ["/", "/discover", "/collections", "/collection/public-list", "/movie/the-vampire-diaries--18165"]) {
    assert.equal(isPrivateSeoPath(path), false);
  }
});
