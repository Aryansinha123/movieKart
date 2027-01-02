import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { carouselScrollTarget } from "../lib/carousel-scroll.mjs";

test("carousel moves one viewport with clamped, wrapping arrows", () => {
  const row = (scrollLeft) => ({scrollLeft, clientWidth: 400, scrollWidth: 1080});
  assert.equal(carouselScrollTarget(row(0), "right"), 400);
  assert.equal(carouselScrollTarget(row(400), "right"), 680);
  assert.equal(carouselScrollTarget(row(680), "right"), 0);
  assert.equal(carouselScrollTarget(row(0), "left"), 680);
  assert.equal(carouselScrollTarget(row(680), "left"), 280);
  assert.equal(carouselScrollTarget(row(280), "left"), 0);
  assert.equal(carouselScrollTarget({scrollLeft: 0, clientWidth: 400, scrollWidth: 300}, "right"), null);
});

test("Continue Watching and movie rows share snapping, responsive controls and native horizontal overflow", async () => {
  const source = await readFile(new URL("../components/home/HomeClient.js", import.meta.url), "utf8");
  assert.match(source, /<HorizontalCarousel label="Continue Watching" compact>/);
  assert.match(source, /<HorizontalCarousel label="movie recommendations">/);
  assert.match(source, /overflow-x-auto snap-x snap-mandatory/);
  assert.match(source, /onClick=\{\(\) => scroll\("left"\)\}/);
  assert.match(source, /onClick=\{\(\) => scroll\("right"\)\}/);
  assert.match(source, /focus-visible:opacity-100 transition-opacity hidden sm:block/);
  assert.match(source, /resumeEpisodeHash\(item\.seasonNumber, item\.episodeNumber\)/);
});