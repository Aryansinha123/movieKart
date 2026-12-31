import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { episodeRuntimeLabel } from "../lib/episode-runtime.mjs";

test("episode runtime displays the supplied minutes including feature-length episodes", () => {
  assert.equal(episodeRuntimeLabel(42), "42 min");
  assert.equal(episodeRuntimeLabel(93), "93 min");
  assert.equal(episodeRuntimeLabel(1), "1 min");
});

test("missing, zero and invalid durations do not produce misleading labels", () => {
  for (const runtime of [null, undefined, 0, -5, "42", NaN, Infinity, 12.5, {}]) {
    assert.equal(episodeRuntimeLabel(runtime), null);
  }
});

test("episode cards use the per-episode TMDB runtime without requiring an air date or extra fetch", () => {
  const seasons = readFileSync(new URL("../components/movie/SeasonsList.js", import.meta.url), "utf8");
  assert.match(seasons, /const runtimeLabel = episodeRuntimeLabel\(episode\.runtime\)/);
  assert.match(seasons, /\(episode\.air_date \|\| runtimeLabel\)/);
  assert.match(seasons, /\{runtimeLabel && <span[^>]*>[\s\S]*?\{runtimeLabel\}<\/span>\}/);
  assert.doesNotMatch(seasons, /episode_run_time/);
});
