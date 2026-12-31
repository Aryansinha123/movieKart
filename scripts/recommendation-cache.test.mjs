import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("recommendation credit lookups reuse public TMDB metadata for a day", () => {
  const source = readFileSync(new URL("../lib/recommendations.js", import.meta.url), "utf8");
  const credits = source.match(/export async function fetchMovieCredits\(movieIdStr\) \{[\s\S]+?\n\}/)?.[0];
  assert.ok(credits);
  assert.match(credits, /\/tv\/\$\{realId\}\/credits/);
  assert.match(credits, /\/movie\/\$\{realId\}\/credits/);
  assert.match(credits, /fetchPublicTmdb\(path\)/);
  assert.doesNotMatch(credits, /no-store/);
});
