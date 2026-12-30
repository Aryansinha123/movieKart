import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const searchComponents = [
  ["components/movie/SearchBar.js", "focused", "setFocused"],
  ["components/navbar/MovieSearch.js", "open", "setOpen"],
];
for (const [path, open, setter] of searchComponents) {
  test(`${path} shares the scrollable result popup and removes nested scroll trapping`, () => {
    const source = file(path);
    assert.ok(source.includes(`useSearchPopup(${open}, panelRef, containerRef, ${setter})`));
    assert.match(source, /ref=\{panelRef\} className="movie-search-popup custom-scrollbar/);
    assert.doesNotMatch(source, /max-h-\[290px\] overflow-y-auto/);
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

test("the shared popup is viewport-sized, touch-scrollable and locks the page only while open", () => {
  const hook = file("components/movie/useSearchPopup.js");
  const css = file("app/globals.css");
  assert.match(hook, /window\.visualViewport/);
  assert.match(hook, /viewport\?\.addEventListener\("resize", fitPanel\)/);
  assert.match(hook, /viewport\?\.removeEventListener\("resize", fitPanel\)/);
  assert.match(hook, /classList\.add\("movie-search-open"\)/);
  assert.match(hook, /if \(!openPopups\) document\.documentElement\.classList\.remove\("movie-search-open"\)/);
  assert.match(css, /html\.movie-search-open,\s*html\.movie-search-open body\s*\{\s*overflow: hidden/);
  assert.match(css, /\.movie-search-popup\s*\{[^}]*max-height:[^}]*overflow-y: auto;[^}]*overscroll-behavior-y: contain;[^}]*touch-action: pan-y/);
});
