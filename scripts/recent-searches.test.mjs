import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleRecentSearches } from "../lib/recent-searches.mjs";

const history = Array.from({ length: 10 }, (_, i) => ({ query: `Search ${10 - i}` }));

test("only the six newest saved searches are exposed to suggestion panels", () => {
  assert.deepEqual(visibleRecentSearches(history), history.slice(0, 6));
  assert.equal(history.length, 10);
});

test("short, empty and not-yet-loaded histories never grow to six", () => {
  assert.deepEqual(visibleRecentSearches(history.slice(0, 3)), history.slice(0, 3));
  assert.deepEqual(visibleRecentSearches([]), []);
  assert.deepEqual(visibleRecentSearches(undefined), []);
});

test("adding a new search moves the previous sixth out of sight", () => {
  const newEntry = { query: "New search" };
  assert.deepEqual(visibleRecentSearches([newEntry, ...history]), [newEntry, ...history.slice(0, 5)]);
});
