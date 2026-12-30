import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { searchPopupLayout, blocksPopupScroll } from "../lib/search-popup.mjs";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const searchComponents = [
  ["components/movie/SearchBar.js", "focused", "setFocused", true],
  ["components/navbar/MovieSearch.js", "open", "setOpen", false],
];
for (const [path, open, setter, inline] of searchComponents) {
  test(`${path} uses an independent results scroller without nested scroll trapping`, () => {
    const source = file(path);
    assert.ok(source.includes(`useSearchPopup(${open}, panelRef, containerRef, ${setter}${inline ? ", true" : ""})`));
    assert.match(source, /ref=\{panelRef\} className="movie-search-popup custom-scrollbar/);
    assert.doesNotMatch(source, /max-h-\[290px\] overflow-y-auto/);
    if (inline) assert.match(source, /<section className="sticky top-20/);
  });
  test(`${path} exposes a mobile-only close button that blurs the input`, () => {
    const source = file(path);
    const button = source.match(/<button\s+type="button"\s+aria-label="Close search"[\s\S]*?<\/button>/)?.[0];
    assert.ok(button);
    assert.ok(button.includes(`${setter}(false)`));
    assert.match(button, /inputRef\.current\?\.blur\(\)/);
    assert.match(button, /lg:hidden/);
    assert.match(source, /<input\s+ref=\{inputRef\}/);
  });
}

test("home search changes direction when the keyboard opens, then restores below placement", () => {
  const anchor = { top: 290, bottom: 342 };
  assert.deepEqual(searchPopupLayout(anchor, { top: 0, height: 800 }, { allowAbove: true }), { placement: "below", maxHeight: 438 });
  assert.deepEqual(searchPopupLayout(anchor, { top: 0, height: 450 }, { allowAbove: true }), { placement: "above", maxHeight: 270 });
  assert.equal(searchPopupLayout(anchor, { top: 0, height: 800 }, { allowAbove: true }).placement, "below");
});

test("navbar follows its own fixed anchor and always opens below", () => {
  assert.deepEqual(searchPopupLayout({ top: 14, bottom: 56 }, { top: 0, height: 400 }, { belowTop: 64 }), { placement: "below", maxHeight: 324 });
  assert.equal(searchPopupLayout({ top: 240, bottom: 310 }, { top: 0, height: 350 }, { belowTop: 318 }).placement, "below");
});

test("visual viewport offset is accounted for and sizing never becomes negative", () => {
  assert.equal(searchPopupLayout({ top: 240, bottom: 280 }, { top: 100, height: 350 }, { allowAbove: true }).maxHeight, 150);
  assert.equal(searchPopupLayout({ top: 590, bottom: 640 }, { top: 0, height: 400 }, { belowTop: 648 }).maxHeight, 0);
});

test("popup scrolling works in both directions and gestures stop at the boundaries", () => {
  const panel = { scrollHeight: 1000, clientHeight: 300, scrollTop: 0 };
  assert.equal(blocksPopupScroll(panel, 80), false);
  assert.equal(blocksPopupScroll(panel, -80), true);
  panel.scrollTop = 300;
  assert.equal(blocksPopupScroll(panel, 80), false);
  assert.equal(blocksPopupScroll(panel, -80), false);
  panel.scrollTop = 700;
  assert.equal(blocksPopupScroll(panel, 80), true);
  assert.equal(blocksPopupScroll(panel, -80), false);
  assert.equal(blocksPopupScroll({ scrollTop: 0, scrollHeight: 100, clientHeight: 300 }, 80), true);
  assert.equal(blocksPopupScroll(panel, 0), false);
});

test("viewport and popup-scoped listeners are cleaned up while the main page remains normally scrollable", () => {
  const hook = file("components/movie/useSearchPopup.js");
  const css = file("app/globals.css");
  assert.match(hook, /window\.visualViewport/);
  for (const event of ["resize", "scroll"]) {
    assert.ok(hook.includes(`viewport?.addEventListener("${event}", fitPanel)`));
    assert.ok(hook.includes(`viewport?.removeEventListener("${event}", fitPanel)`));
  }
  for (const event of ["wheel", "touchstart", "touchmove", "touchend", "touchcancel"]) {
    assert.match(hook, new RegExp(`panel\\.addEventListener\\("${event}"`));
    assert.match(hook, new RegExp(`panel\\.removeEventListener\\("${event}"`));
  }
  assert.doesNotMatch(hook, /scrollIntoView|document\.body\.style|documentElement\.classList/);
  assert.doesNotMatch(css, /movie-search-open/);
  assert.match(css, /\.movie-search-popup\s*\{[^}]*max-height:[^}]*overflow-y: auto;[^}]*overscroll-behavior-y: contain;[^}]*touch-action: pan-y/);
  assert.match(css, /\.home-search-popup\[data-search-placement="above"\]\s*\{[^}]*bottom: 100%/);
});
