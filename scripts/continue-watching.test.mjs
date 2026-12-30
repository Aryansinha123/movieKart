import test from "node:test";
import assert from "node:assert/strict";
import { startedSeriesIds, continueWatchingProgress } from "../lib/continue-watching.mjs";

const seasons = [
  { season_number: 0, episode_count: 5 },
  { season_number: 2, episode_count: 8 },
  { season_number: 1, episode_count: 10 },
  { season_number: 3, episode_count: 0 },
];

test("lists only valid started series, deduplicating and excluding watched/hidden shows", () => {
  const progress = new Map([
    ["tv1_s1", 3], ["tv1_s2", 1], ["tv2_s1", 0],
    ["tv3_s1", 1], ["tv4_s1", 1], ["tv5_s0", 1], ["bad", 1],
    ["tv6_s1", -1], ["tv7_s1", 1.5],
  ]);
  assert.deepEqual(startedSeriesIds(progress, [-3, "-4"]), [-1]);
});

test("advances through the current season", () => {
  assert.deepEqual(continueWatchingProgress({ tv1_s1: 3 }, -1, seasons), {
    seasonNumber: 1, episodeNumber: 4, watchedEpisodes: 3, totalEpisodes: 18,
  });
});

test("advances to the next regular season at a season boundary", () => {
  assert.deepEqual(continueWatchingProgress({ tv1_s1: 10 }, -1, seasons), {
    seasonNumber: 2, episodeNumber: 1, watchedEpisodes: 10, totalEpisodes: 18,
  });
});

test("continues after a later checkpoint, even when earlier seasons were skipped", () => {
  assert.deepEqual(continueWatchingProgress({ tv1_s2: 4 }, -1, seasons), {
    seasonNumber: 2, episodeNumber: 5, watchedEpisodes: 4, totalEpisodes: 18,
  });
});

test("excludes completed, unstarted and special-only progress", () => {
  assert.equal(continueWatchingProgress({ tv1_s1: 10, tv1_s2: 8 }, -1, seasons), null);
  assert.equal(continueWatchingProgress({ tv1_s2: 8 }, -1, seasons), null);
  assert.equal(continueWatchingProgress({ tv1_s0: 5 }, -1, seasons), null);
  assert.equal(continueWatchingProgress({ tv2_s1: 4 }, -1, seasons), null);
});

test("caps stale checkpoint counts to actual season lengths", () => {
  assert.deepEqual(continueWatchingProgress({ tv1_s1: 99, tv1_s2: 2 }, -1, seasons), {
    seasonNumber: 2, episodeNumber: 3, watchedEpisodes: 12, totalEpisodes: 18,
  });
});