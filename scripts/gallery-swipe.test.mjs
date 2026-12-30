import { test } from "node:test";
import assert from "node:assert/strict";
import { gallerySwipeDirection, isVerticalMotion } from "../lib/gallery-swipe.mjs";

test("horizontal swipes navigate in opposite directions", () => {
  assert.equal(gallerySwipeDirection(-80, 15), "next");
  assert.equal(gallerySwipeDirection(75, -20), "previous");
});

test("taps, small drags, diagonal and vertical movements do not navigate", () => {
  assert.equal(gallerySwipeDirection(3, 1), null);
  assert.equal(gallerySwipeDirection(-49, 0), null);
  assert.equal(gallerySwipeDirection(70, 70), null);
  assert.equal(gallerySwipeDirection(-60, 100), null);
  assert.equal(gallerySwipeDirection(100, 2, true), null);
  assert.equal(isVerticalMotion(3, 15), true);
  assert.equal(isVerticalMotion(15, 3), false);
  assert.equal(isVerticalMotion(0, 8), false);
});
