import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fetchMovieBatchMap, missingActivityMovieIds, fetchMovieDetailsBatch } from "../lib/movie-batch.mjs";

test("home feed requests each missing signed movie or TV ID exactly once", async () => {
  const activities = [2, "2", -2, "-2", 3, 4, "oops", "", null, 0].map(movieId => ({ movieId }));
  const missing = missingActivityMovieIds(activities, { 3: null, 4: { id: 4 } });
  assert.deepEqual(missing, [2, -2]);
  const calls = [];
  const movieMap = await fetchMovieBatchMap([...missing, 2, -2, 5], {
    fetcher: async (url, init) => {
      calls.push([url, init]);
      return { ok: true, json: async () => ({
        success: true,
        movies: [{ id: -2, title: "TV show" }, { id: 99 }, { id: 2, title: "Movie" }, null]
      }) };
    },
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "/api/movies/batch");
  assert.equal(calls[0][1].method, "POST");
  assert.deepEqual(JSON.parse(calls[0][1].body), { ids: [2, -2, 5] });
  assert.deepEqual(movieMap, { 2: { id: 2, title: "Movie" }, "-2": { id: -2, title: "TV show" }, 5: null });
});

test("empty or fully cached activity lists do not trigger network requests", async () => {
  const fetcher = () => assert.fail("unexpected request");
  const missing = missingActivityMovieIds([{ movieId: 1 }, { movieId: "-2" }], { 1: null, "-2": {} });
  assert.deepEqual(await fetchMovieBatchMap(missing, { fetcher }), {});
});

test("request failures, invalid JSON and partial batch responses remain safe", async () => {
  for (const fetcher of [
    async () => ({ ok: false }),
    async () => { throw new Error("offline"); },
    async () => ({ ok: true, json: async () => { throw new Error("invalid JSON"); } }),
    async () => ({ ok: true, json: async () => ({ success: false }) }),
  ]) {
    assert.deepEqual(await fetchMovieBatchMap([1, -2], { fetcher }), { 1: null, "-2": null });
  }
});

test("aborted hydration does not mark every movie as missing", async () => {
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    fetchMovieBatchMap([1], { signal: controller.signal, fetcher: async (_, { signal }) => {
      assert.equal(signal, controller.signal);
      signal.throwIfAborted();
    }}),
    { name: "AbortError" },
  );
});

test("server batch deduplicates requests and preserves signed IDs, ordering and existing duplicate response semantics", async () => {
  const calls = [];
  const result = await fetchMovieDetailsBatch([1, "-1", "1", 2, "bad", -1, 3], async id => {
    calls.push(id);
    if (id === "2") throw new Error("unavailable");
    if (id === "3") return null;
    return { id: Number(id) };
  });
  assert.deepEqual(calls, ["1", "-1", "2", "3"]);
  assert.deepEqual(result, [{ id: 1 }, { id: -1 }, { id: 1 }, { id: -1 }]);
});

test("server batch keeps upstream concurrency bounded", async () => {
  let active = 0;
  let peak = 0;
  const rows = await fetchMovieDetailsBatch(Array.from({ length: 75 }, (_, i) => i + 1), async id => {
    active++;
    peak = Math.max(peak, active);
    await Promise.resolve();
    active--;
    return { id: Number(id) };
  }, 7);
  assert.equal(peak, 7);
  assert.equal(rows.length, 75);
});

test("HomeClient and API route wire the tested batch helpers", async () => {
  const home = await readFile(new URL("../components/home/HomeClient.js", import.meta.url), "utf8");
  const feed = home.slice(home.indexOf("function FriendsActivityFeed()"), home.indexOf("function FriendsActivityFeed()") + 2500);
  assert.match(feed, /missingActivityMovieIds\(activities, movieMapRef.current\)/);
  assert.match(feed, /fetchMovieBatchMap\(missing, \{ signal: controller.signal \}\)/);
  assert.doesNotMatch(feed, /fetch\(`\/api\/movies\/\$\{id\}/);
  const route = await readFile(new URL("../app/api/movies/batch/route.js", import.meta.url), "utf8");
  assert.match(route, /fetchMovieDetailsBatch\(ids, fetchMovieDetail\)/);
});
