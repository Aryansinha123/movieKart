import { test } from "node:test";
import assert from "node:assert/strict";
import { episodeOverviewPreview } from "../lib/episode-overview.mjs";

test("short episode descriptions appear in full without Read more", () => {
  assert.deepEqual(episodeOverviewPreview("Short synopsis."), { fullText: "Short synopsis.", preview: "Short synopsis.", truncated: false });
  assert.equal(episodeOverviewPreview("").truncated, false);
});

test("long descriptions always expose Read more and retain the full original text", () => {
  const text = "An extended episode synopsis with many details. ".repeat(12).trim();
  const result = episodeOverviewPreview(text);
  assert.equal(result.truncated, true);
  assert.equal(result.fullText, text);
  assert.ok(result.preview.length <= 150);
  assert.ok(text.startsWith(result.preview));
  assert.notEqual(result.preview.slice(-3), "...");
  assert.notEqual(result.preview.slice(-1), "…");
});

test("long unbroken text and unicode are not lost or split incorrectly", () => {
  const result = episodeOverviewPreview("🎬".repeat(20), 6);
  assert.equal(Array.from(result.preview).length, 6);
  assert.equal(result.fullText, "🎬".repeat(20));
  assert.equal(result.truncated, true);
});
