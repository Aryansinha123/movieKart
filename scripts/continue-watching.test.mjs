import test from "node:test";
import assert from "node:assert/strict";
import { startedSeriesIds, continueWatchingProgress, legacyWatchedContinuation, resumeSeries } from "../lib/continue-watching.mjs";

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
const datedSeasons = [
  { season_number: 0, episode_count: 3, air_date: "2025-01-01" },
  { season_number: 1, episode_count: 8, air_date: "2024-02-01" },
  { season_number: 2, episode_count: 8, air_date: "2025-07-01" },
  { season_number: 3, episode_count: 8, air_date: "2027-02-01" },
  { season_number: 4, episode_count: 8, air_date: null },
];
const today = "2026-12-30";

test("legacy watched TV IDs become candidates without episode marks", () => {
  assert.deepEqual(startedSeriesIds({}, [-4], [-1, -4, 5, -1]), [-1]);
});
test("legacy whole-series mark before season premiere resumes at newly released season", () => {
  assert.deepEqual(legacyWatchedContinuation({}, -1, datedSeasons, "2025-01-15", today), {
    seasonNumber: 2, episodeNumber: 1, watchedEpisodes: null, totalEpisodes: null, legacy: true,
  });
});
test("legacy entry with newer explicit progress resumes after that checkpoint", () => {
  assert.deepEqual(legacyWatchedContinuation({ tv1_s2: 3 }, -1, datedSeasons, "2025-01-15", today), {
    seasonNumber: 2, episodeNumber: 4, watchedEpisodes: null, totalEpisodes: null, legacy: true,
  });
});
test("does not resurrect completed legacy entries or future/unconfirmed seasons", () => {
  assert.equal(legacyWatchedContinuation({}, -1, datedSeasons, "2025-08-01", today), null);
  assert.equal(legacyWatchedContinuation({ tv1_s2: 8 }, -1, datedSeasons, "2025-01-15", today), null);
  assert.equal(legacyWatchedContinuation({}, -1, datedSeasons, null, today), null);
  assert.equal(legacyWatchedContinuation({}, -1, datedSeasons, "2023-01-01", today), null);
  assert.equal(legacyWatchedContinuation({}, -1, datedSeasons, "2025-07-01", today), null);
});
test("previous automatically completed checkpoint resumes at new aired season only", () => {
  assert.deepEqual(continueWatchingProgress({ tv1_s1: 8 }, -1, datedSeasons, today), {
    seasonNumber: 2, episodeNumber: 1, watchedEpisodes: 8, totalEpisodes: 16,
  });
  assert.equal(continueWatchingProgress({ tv1_s1: 8, tv1_s2: 8 }, -1, datedSeasons, today), null);
});test("manual watched mark does not hide an explicitly started partial season released before the mark", () => {
  const tvd = Array.from({ length: 8 }, (_, i) => ({
    season_number: i + 1, episode_count: 22, air_date: `${2009 + i}-10-01`,
  }));
  assert.deepEqual(resumeSeries({ tv1_s6: 8 }, -1, tvd, {
    manualWatched: true, watchedAt: "2026-09-01", today,
  }), { seasonNumber: 6, episodeNumber: 9, watchedEpisodes: 8, totalEpisodes: 176 });
  assert.equal(resumeSeries({ tv1_s8: 22 }, -1, tvd, {
    manualWatched: true, watchedAt: "2026-09-01", today,
  }), null);
});

test("manual watched partial progress survives missing historical activity; legacy rules remain intact", () => {
  assert.equal(resumeSeries({ tv1_s2: 3 }, -1, datedSeasons, { manualWatched: true, today }).episodeNumber, 4);
  assert.equal(resumeSeries({}, -1, datedSeasons, { manualWatched: true, watchedAt: "2025-01-15", today }).seasonNumber, 2);
  assert.equal(resumeSeries({ tv1_s1: 8 }, -1, datedSeasons, { manualWatched: true, watchedAt: "2025-08-01", today }), null);
});
