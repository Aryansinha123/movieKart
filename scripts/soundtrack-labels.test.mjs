import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../components/movie/MusicSection.js", import.meta.url), "utf8");

test("album selectors show the actual title, with a type fallback", () => {
  assert.match(source, /soundtrackData\.albums\.map\(\(album, idx\)/);
  assert.match(source, /\{album\.title\?\.trim\(\) \|\| \(album\.albumType === "score" \? "Original Score" : "Soundtrack"\)\}/);
  assert.match(source, /aria-pressed=\{activeAlbumIndex === idx\}/);
});

test("long album names wrap without forcing horizontal overflow", () => {
  assert.match(source, /flex flex-wrap min-w-0 max-w-full/);
  assert.match(source, /min-w-0 max-w-full whitespace-normal break-words/);
});
