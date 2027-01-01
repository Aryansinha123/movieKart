import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mapTmdbResult } from "../lib/tmdb.js";
import { selectTopActors, buildSameCastGroups } from "../lib/same-cast.mjs";

const actors = [
  { id: 101, name: "First", profile_path: "/first.jpg" },
  { id: 102, name: "Second" },
  { id: 103, name: "Third" },
  { id: 104, name: "Fourth" },
];

const movie = (id, title = "Movie") => ({
  id, title, media_type: "movie", genre_ids: [18], original_language: "en",
});
const series = (id, name = "Series") => ({
  id, name, media_type: "tv", genre_ids: [18], original_language: "en",
});
const credits = [
  { cast: [movie(7, "Film"), movie(7, "Duplicate film"), series(8, "Other show"), series(50, "Current")] },
  { cast: [series(7, "Show with same numeric ID as film"), movie(9, "Other film")] },
  { cast: [series(10, "Only other title")] },
];

test("top three distinct valid actors follow the original TMDB cast order", () => {
  assert.deepEqual(selectTopActors([actors[0], null, { id: "101", name: "Duplicate role" }, { id: 500 }, ...actors.slice(1)]), actors.slice(0, 3));
  assert.deepEqual(selectTopActors(actors.slice(0, 1)), actors.slice(0, 1));
  assert.deepEqual(selectTopActors(null), []);
});

test("actor carousel groups include signed TV credits, exclude the current title, and retain single-item groups", () => {
  const candidateList = [
    { ...movie(7), recommendationScore: 10 },
    { ...mapTmdbResult(series(7)), recommendationScore: 100 },
    { ...mapTmdbResult(series(8)), recommendationScore: 20 },
    { ...movie(9), recommendationScore: 30 },
    { ...mapTmdbResult(series(10)), recommendationScore: 40 },
    { ...mapTmdbResult(series(50)), recommendationScore: 90 },
    { ...movie(7), recommendationScore: 10 },
    { ...movie(50), recommendationScore: 80 },
  ];
  const groups = buildSameCastGroups(actors.slice(0, 3), credits, candidateList, mapTmdbResult, -50);
  assert.deepEqual(groups.map(group => group.actor.id), [101, 102, 103]);
  assert.deepEqual(groups.map(group => group.movies.map(item => item.id)), [[-8, 7], [-7, 9], [-10]]);
  assert.deepEqual(groups[0].actor, actors[0]);
});

test("empty or unavailable credit groups are omitted rather than filled with unrelated movies", () => {
  const candidates = [{ ...movie(7), recommendationScore: 10 }];
  const result = buildSameCastGroups(
    actors.slice(0, 3),
    [undefined, { cast: [] }, { cast: [movie(7)] }],
    candidates,
    mapTmdbResult,
    -50,
  );
  assert.deepEqual(result.map(group => group.actor.id), [103]);
  assert.deepEqual(result[0].movies.map(item => item.id), [7]);
});

test("recommendations GET returns the three actor carousel payloads for a series", async () => {
  // Exercise the actual route with deterministic TMDB and database fixtures.
  // No external services are required for this regression test.
  const source = readFileSync(new URL("../app/api/movies/[id]/recommendations/route.js", import.meta.url), "utf8")
    .replace(/^import[\s\S]*?;\r?\n/gm, "")
    .replace("export async function GET", "async function GET");
  const deps = {
    NextResponse: { json: (data, options) => ({ data, status: options?.status || 200 }) },
    connectDB: async () => {},
    getUserFromToken: () => null,
    User: {},
    fetchSimilarMovies: async () => [],
    fetchTMDBRecommendations: async () => [],
    fetchMovieDetail: async () => ({
      ...mapTmdbResult(series(50)),
      genres: [{ id: 18 }],
      credits: { cast: [actors[0], actors[0], ...actors.slice(1)], crew: [] },
    }),
    mapTmdbResult,
    fetchPersonCredits: async id => credits[actors.findIndex(actor => actor.id === id)],
    MOODS: {},
    fetchPublicTmdb: async () => ({ ok: true, json: async () => ({ results: [] }) }),
    selectTopActors,
    buildSameCastGroups,
  };
  const get = new Function(...Object.keys(deps), source + "\nreturn GET;")(...Object.values(deps));
  const result = await get({}, { params: Promise.resolve({ id: "-50" }) });
  assert.equal(result.status, 200);
  assert.deepEqual(result.data.sameCast.map(group => group.actor.name), ["First", "Second", "Third"]);
  const groups = result.data.sameCast.map(group => group.movies.map(item => item.id));
  assert.deepEqual(new Set(groups[0]), new Set([7, -8]));
  assert.deepEqual(new Set(groups[1]), new Set([-7, 9]));
  assert.deepEqual(groups[2], [-10]);
  assert.ok(groups.every(group => group.length === new Set(group).size));
  assert.ok(groups.every(group => !group.includes(-50)));
});

test("the existing responsive carousel maps every actor group and cancels previous title requests", () => {
  const source = readFileSync(new URL("../components/movie/Recommendations.js", import.meta.url), "utf8");
  assert.match(source, /data\.sameCast\.map\(\(group\)/);
  assert.match(source, /key=\{group\.actor\.id\}/);
  assert.match(source, /movies=\{group\.movies\}/);
  assert.match(source, /overflow-x-auto/);
  assert.match(source, /signal: controller\.signal/);
  assert.match(source, /return \(\) => controller\.abort\(\)/);
});
