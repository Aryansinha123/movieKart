import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHomeResponseCache } from "../lib/home-response-cache.mjs";

test("same-session cache avoids duplicate navigation and concurrent requests", async () => {
  let calls = 0;
  const cache = createHomeResponseCache();
  const fetcher = async () => { calls++; return { personal: 1 }; };
  const a = cache.load("a", "recommendations", fetcher);
  const b = cache.load("a", "recommendations", fetcher);
  assert.equal(a, b);
  assert.deepEqual(await a, { personal: 1 });
  assert.deepEqual(cache.read("a", "recommendations"), { value: {personal:1}, fresh:true });
  await cache.load("a", "recommendations", fetcher);
  assert.equal(calls, 1);
  await cache.load("a", "taste", fetcher);
  assert.equal(calls, 2);
});

test("expired and invalidated entries remain renderable while refreshing; failures do not overwrite", async () => {
  let now = 0;
  const cache = createHomeResponseCache(() => now);
  await cache.load("a", "taste", async () => 1);
  now = 5 * 60 * 1000;
  assert.deepEqual(cache.read("a", "taste"), {value:1, fresh:false});
  await assert.rejects(cache.load("a", "taste", async () => { throw new Error("offline"); }));
  assert.equal(cache.read("a", "taste").value, 1);
  await cache.load("a", "taste", async () => 2);
  cache.invalidate("a");
  assert.deepEqual(cache.read("a", "taste"), {value:2, fresh:false});
  now += 30 * 60 * 1000;
  assert.equal(cache.read("a", "taste"), null);
});

test("old in-flight response cannot repopulate after invalidation, logout or account switch", async () => {
  const cache = createHomeResponseCache();
  let resolveOld;
  const old = cache.load("a", "taste", () => new Promise(resolve => { resolveOld = resolve; }));
  await Promise.resolve();
  cache.invalidate("a");
  await cache.load("a", "taste", async () => "new");
  resolveOld("old");
  assert.equal(await old, undefined);
  assert.equal(cache.read("a", "taste").value, "new");
  cache.clear();
  assert.equal(cache.read("a", "taste"), null);
  await cache.load("a", "taste", async () => "A");
  assert.equal(cache.read("b", "taste"), null);
  await cache.load("b", "taste", async () => "B");
  assert.equal(cache.read("a", "taste"), null);
});

test("homepage uses cached personalized values without a loading mask; root mutations invalidate cache", async () => {
  const [home, provider, navbar] = await Promise.all(["components/home/HomeClient.js","components/providers/UserProvider.js","components/navbar/Navbar.js"].map(file => readFile(new URL("../"+file, import.meta.url), "utf8")));
  assert.match(home, /setValue\(cached \? cached.value : null\)/);
  assert.match(home, /setBusy\(!cached\)/);
  assert.match(home, /if \(cached\?\.fresh\) return/);
  assert.match(home, /active && validToken\(\) === token && requestVersion === version/);
  assert.match(provider, /homeResponseCache.invalidate\(localStorage.getItem\("token"\)\)/);
  assert.match(navbar, /homeResponseCache.clear\(\)/);
  assert.match(home, /"home-auth-change", refresh/);
});