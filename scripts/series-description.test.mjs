import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { episodeOverviewPreview } from "../lib/episode-overview.mjs";

test("short series overviews always show all their text even when wrapping", () => {
  const description = "An adventurous family takes their first long journey. ".repeat(3).trim();
  const synopsis = episodeOverviewPreview(description, 180);
  assert.equal(synopsis.truncated, false);
  assert.equal(synopsis.preview, description);
});

test("long TV and season descriptions keep a recoverable full synopsis", () => {
  const description = "An adventurous family takes their first long journey.\n".repeat(10).trim();
  for (const limit of [150, 180]) {
    const synopsis = episodeOverviewPreview(description, limit);
    assert.equal(synopsis.truncated, true);
    assert.equal(synopsis.fullText, description);
    assert.ok(description.startsWith(synopsis.preview));
    assert.ok(synopsis.preview.length <= limit);
  }
});

test("Movie and TV detail descriptions share a responsive, recoverable overview", () => {
  const details = readFileSync(new URL("../app/movie/[id]/page.js", import.meta.url), "utf8");
  assert.match(details, /movie\.media_type === "tv" \? \(\s*<ExpandableSeriesDescription overview=\{movie\.overview\}[^>]*\/\>\s*\) : \(\s*<ExpandableOverview overview=\{movie\.overview\}/);
  const series = readFileSync(new URL("../components/movie/ExpandableSeriesDescription.js", import.meta.url), "utf8");
  assert.doesNotMatch(series, /line-clamp|truncate\b|overflow-hidden/);
  assert.match(series, /expanded \|\| !truncated \? fullText :/);
  assert.match(series, /<span className="md:hidden">\{preview\}/);
  assert.match(series, /<span className="hidden md:inline">\{fullText\}/);
  assert.match(series, /<button[\s\S]*?aria-expanded=\{expanded\}[\s\S]*?aria-controls=\{descriptionId\}[\s\S]*?className="[^"]*md:hidden"/);
  assert.match(series, /expanded \? "Show less" : "Read more"/);
  const movie = readFileSync(new URL("../components/movie/ExpandableOverview.js", import.meta.url), "utf8");
  assert.match(movie, /<ExpandableSeriesDescription overview=\{overview\}/);
  assert.doesNotMatch(movie, /line-clamp/);
  const seasons = readFileSync(new URL("../components/movie/SeasonsList.js", import.meta.url), "utf8");
  assert.match(seasons, /<\/button>\s*\{!isSelected && season\.overview && \(\s*<ExpandableSeriesDescription/);
  assert.match(seasons, /<ExpandableSeriesDescription\s+overview=\{seasonDetails\?\.overview \|\| activeSeason\?\.overview\}/);
  assert.doesNotMatch(seasons, /line-clamp-2/);
});
