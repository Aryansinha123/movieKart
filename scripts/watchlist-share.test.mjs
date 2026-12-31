import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createWatchlistShareToken, isWatchlistShareToken, sharedWatchlistPayload, watchlistShareHeaders } from '../lib/watchlist-share.mjs';

test('share tokens use 256-bit random entropy and reject arbitrary identifiers', () => {
  const tokens = Array.from({ length: 50 }, createWatchlistShareToken);
  assert.equal(new Set(tokens).size, 50);
  for (const token of tokens) assert.ok(isWatchlistShareToken(token));
  for (const token of [null, '', 'username', 'abc', '../secret', 'A'.repeat(64), 'a'.repeat(63), 'a'.repeat(65), {}]) assert.equal(isWatchlistShareToken(token), false);
});

test('public projection contains only unique signed title IDs, newest first', () => {
  assert.deepEqual(sharedWatchlistPayload([1, -1, '2', 0, 'bad', 1, null]), { ids: [2, -1, 1] });
  assert.deepEqual(sharedWatchlistPayload(null), { ids: [] });
  assert.deepEqual(sharedWatchlistPayload({ email: 'private', watchlist: [2] }), { ids: [] });
});

test('private sharing responses are non-cacheable, non-indexable and do not leak referrers', () => {
  assert.match(watchlistShareHeaders['Cache-Control'], /private.*no-store/);
  assert.match(watchlistShareHeaders['X-Robots-Tag'], /noindex/);
  assert.equal(watchlistShareHeaders['Referrer-Policy'], 'no-referrer');
});

test('management routes authenticate owner for every method; public route projects IDs only', async () => {
  const admin = await readFile(new URL('../app/api/watchlist/share/route.js', import.meta.url), 'utf8');
  const shared = await readFile(new URL('../app/api/watchlist/shared/[token]/route.js', import.meta.url), 'utf8');
  const schema = await readFile(new URL('../models/WatchlistShare.js', import.meta.url), 'utf8');
  assert.equal((admin.match(/await owner\(req\)/g) || []).length, 3);
  assert.equal((admin.match(/if \(!user\).*401/g) || []).length, 3);
  assert.match(admin, /\$setOnInsert: \{ token: createWatchlistShareToken\(\) \}/);
  assert.match(admin, /deleteOne\(\{ ownerId: user\._id \}\)/);
  assert.match(shared, /if \(!isWatchlistShareToken\(token\)\) return unavailable\(\)/);
  assert.match(shared, /findOne\(\{ token \}\)\.select\("ownerId -_id"\)/);
  assert.match(shared, /findById\(share\.ownerId\)\.select\("watchlist -_id"\)/);
  assert.match(shared, /sharedWatchlistPayload\(user\.watchlist\)/);
  assert.match(schema, /ownerId:.*unique: true/);
  assert.match(schema, /token:.*unique: true/);
});

test('sharing is opt-in, no automatic link creation or per-title browser requests', async () => {
  const ui = await readFile(new URL('../components/watchlist/WatchlistShare.js', import.meta.url), 'utf8');
  const page = await readFile(new URL('../app/watchlist/share/[token]/page.js', import.meta.url), 'utf8');
  assert.match(ui, /onClick=\{\(\) => changeShare\("POST"\)\}/);
  assert.match(ui, /onClick=\{\(\) => changeShare\("DELETE"\)\}/);
  assert.match(ui, /including future changes/);
  assert.match(page, /fetch\("\/api\/movies\/batch"/);
  assert.match(page, /prefetch=\{false\}/);
  assert.doesNotMatch(page, /\/api\/movies\/\$\{/);
});
