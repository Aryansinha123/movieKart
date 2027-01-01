import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const css = source("components/collection/CollectionCardActions.module.css");
const user = source("components/collection/UserCollectionCard.js");
const curated = source("components/collection/CuratedCollectionCard.js");

test("collection card controls are visible and usable by default on phones and touch devices", () => {
  const [base, desktop] = css.split("@media");
  assert.match(base, /\.action\s*\{\s*opacity:\s*1;\s*pointer-events:\s*auto;/);
  assert.match(base, /min-width:\s*44px;\s*min-height:\s*44px/);
  assert.match(desktop, /\(min-width:\s*768px\) and \(hover:\s*hover\) and \(pointer:\s*fine\)/);
  assert.match(desktop, /\.card\s*>\s*\.action\s*\{\s*opacity:\s*0;\s*pointer-events:\s*none;/);
  assert.match(desktop, /\.card:hover\s*>\s*\.action,\s*\.card:focus-within\s*>\s*\.action\s*\{\s*opacity:\s*1;\s*pointer-events:\s*auto;/);
});

test("both saved collection remove buttons and curated save control use the responsive rule", () => {
  assert.match(user, /import styles from "\.\/CollectionCardActions\.module\.css"/);
  assert.match(curated, /import styles from "\.\/CollectionCardActions\.module\.css"/);
  assert.equal((user.match(/\$\{styles\.action\}/g) || []).length, 2);
  assert.equal((user.match(/\$\{styles\.card\}/g) || []).length, 2);
  assert.equal((user.match(/aria-label="Remove from library"/g) || []).length, 2);
  assert.match(curated, /\$\{styles\.card\}/);
  assert.match(curated, /\$\{styles\.action\}[\s\S]*?<SaveCuratedButton/);
  assert.doesNotMatch(user + curated, /opacity-0 group-hover:opacity-100/);
});

test("saved action targets do not occupy the owner and Featured badge positions", () => {
  assert.match(user, /hasRemoveAction=\{Boolean\(onRemove\)\}/);
  assert.match(user, /onRemove \? "right-16" : "right-3"/);
  assert.match(curated, /hasRemoveAction \? "right-16" : "right-3"/);
  assert.match(curated, /className="p-4 pr-16"/);
});
