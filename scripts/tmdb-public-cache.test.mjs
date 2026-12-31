import test from "node:test";
import assert from "node:assert/strict";
import { createPublicTmdbFetcher, publicTmdbRevalidateSeconds, PUBLIC_TMDB_RESPONSE_OPTIONS } from "../lib/tmdb-public-cache.mjs";

test("TTL keeps release trackers and live discovery fresh", () => {
  for (const path of ["/trending/all/day", "/discover/movie?x=1", "/search/tv?query=test", "/tv/123", "/movie/456", "/collection/789", "/tv/airing_today"]) {
    assert.equal(publicTmdbRevalidateSeconds(path), 600);
  }
  assert.equal(publicTmdbRevalidateSeconds("/tv/123/season/6?append_to_response=credits"), 3600);
  assert.equal(publicTmdbRevalidateSeconds("/movie/123?append_to_response=credits"), 3600);
  assert.equal(publicTmdbRevalidateSeconds("/person/123/combined_credits"), 86400);
});

test("rejects private TMDB paths and credentials in caller query", () => {
  for (const path of ["/account/1", "/movie/123/account_states", "/tv/123?append_to_response=account_states", "/movie/1?session_id=private", "/movie/1?api_key=caller-key", "/movie/../account/1", "/movie/1?SESSION_ID=private"]) {
    assert.throws(() => publicTmdbRevalidateSeconds(path));
  }
});

test("persistent-cache fetch options, normalized keys and independent JSON", async () => {
  const calls = [];
  let resolve;
  const gate = new Promise(r => { resolve = r; });
  const get = createPublicTmdbFetcher({
    getApiKey: () => "server-api-key",
    fetchImpl: async (url, init) => {
      calls.push({url, init});
      await gate;
      return Response.json({results:[{id: 1}]});
    },
  });
  const a = get("/movie/1?b=2&a=1");
  const b = get("/movie/1?a=1&b=2");
  resolve();
  const [res1,res2] = await Promise.all([a,b]);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].init.next, {revalidate:600});
  assert.equal(calls[0].init.method, "GET");
  assert.equal(calls[0].init.cache, undefined);
  assert.equal(new URL(calls[0].url).searchParams.get("api_key"), "server-api-key");
  const data = await res1.json();
  data.results[0].id = -9;
  assert.equal((await res2.json()).results[0].id, 1);
});

test("failed HTTP and network responses never stay in pending map", async () => {
  let calls = 0;
  const token = "header."+"x".repeat(60);
  const get = createPublicTmdbFetcher({
    getApiKey: () => token,
    fetchImpl: async (url, init) => {
      calls++;
      assert.equal(init.headers.Authorization, `Bearer ${token}`);
      assert.equal(new URL(url).searchParams.has("api_key"), false);
      if (calls === 1) return new Response("upstream error", {status:503});
      if (calls === 2) throw new Error("network failure");
      return Response.json({id:1});
    },
  });
  const first = await get("/person/1", {retries:0});
  assert.equal(first.ok, false);
  assert.equal(first.status, 503);
  assert.equal(await first.text(), "upstream error");
  await assert.rejects(get("/person/1", {retries:0}), /network failure/);
  assert.equal((await get("/person/1")).ok, true);
  assert.equal(calls, 3);
});

test("public API response cache policy is explicit", () => {
  assert.match(PUBLIC_TMDB_RESPONSE_OPTIONS.headers["Cache-Control"], /public, max-age=60, s-maxage=120/);
});

test("all existing curated collection paths and public lookups remain valid", async () => {
  const { readFileSync } = await import("node:fs");
  const definitions = readFileSync(new URL("../lib/curatedCollectionsData.js", import.meta.url), "utf8");
  const discoverPaths = [...definitions.matchAll(/discoverPath:\s*"([^"]+)"/g)].map(m => m[1]);
  assert.ok(discoverPaths.length > 5);
  for (const path of discoverPaths) {
    assert.equal(publicTmdbRevalidateSeconds(path + "&page=1"), 600);
  }
  for (const path of ["/movie/99/recommendations?page=1", "/tv/99/recommendations?page=1", "/tv/99/credits", "/movie/99/credits", "/movie/99?append_to_response=keywords,credits"]) {
    assert.ok(publicTmdbRevalidateSeconds(path) > 0);
  }
});
