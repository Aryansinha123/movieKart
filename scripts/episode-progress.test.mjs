import { test } from "node:test";
import assert from "node:assert/strict";
import { validSeriesId, validSeason, validEpisode, progressKey, progressForSeries, previousSeasonUpdates, isSeriesFinalEpisode } from "../lib/episode-progress.mjs";

test("negative TV IDs only; no movie IDs or path injection", () => {
  assert.equal(validSeriesId(-123), true);
  for (const id of [123, 0, "-123", -1.2, null, NaN]) assert.equal(validSeriesId(id), false);
  assert.throws(() => progressKey(-123, "1.$"));
  assert.equal(validSeason(0), false);
  assert.equal(validEpisode(0), false);
});
test("marking episode eight stores one cumulative season checkpoint", () => {
  const key = progressKey(-123, 4);
  const progress = progressForSeries({ [key]: 8, tv123_s3: 2, tv124_s4: 9 }, -123);
  assert.deepEqual(progress, { 3: 2, 4: 8 });
  assert.deepEqual(Array.from({length: 10}, (_, i) => i+1).filter(n => n <= progress[4]), [1,2,3,4,5,6,7,8]);
});
test("mark previous seasons excludes current, future and specials", () => {
  const seasons = [0,1,2,3,4,5].map(season_number => ({ season_number, episode_count: season_number+5 }));
  assert.deepEqual(previousSeasonUpdates(-123, 4, seasons), {
    "seriesEpisodeProgress.tv123_s1": 6,
    "seriesEpisodeProgress.tv123_s2": 7,
    "seriesEpisodeProgress.tv123_s3": 8
  });
  assert.equal(previousSeasonUpdates(-123, 9, seasons), null);
  assert.deepEqual(previousSeasonUpdates(-123, 1, seasons), {});
});

test("only the final regular season's final episode completes a series", () => {
  const seasons = [{season_number: 0, episode_count: 32},
    {season_number: 1, episode_count: 8}, {season_number: 2, episode_count: 10},
    {season_number: 3, episode_count: 0}];
  assert.equal(isSeriesFinalEpisode(seasons, 2, 10), true);
  assert.equal(isSeriesFinalEpisode(seasons, 1, 8), false);
  assert.equal(isSeriesFinalEpisode(seasons, 2, 9), false);
  assert.equal(isSeriesFinalEpisode(seasons, 0, 32), false);
  assert.equal(isSeriesFinalEpisode(null, 2, 10), false);
});
