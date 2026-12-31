import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  NOTIFICATION_POLL_INTERVAL_MS,
  SPORTS_POLL_INTERVAL_MS,
  PANEL_REFRESH_MIN_AGE_MS,
  startVisiblePolling,
} from "../lib/visible-polling.mjs";

class Visibility extends EventTarget {
  visibilityState = "visible";
  set(state) {
    this.visibilityState = state;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

const flush = () => new Promise(setImmediate);

function setup(state = "visible") {
  const visibilityTarget = new Visibility();
  visibilityTarget.visibilityState = state;
  let time = 0;
  let counter = 0;
  const scheduled = new Map();
  const timers = {
    setTimeout(callback, interval) {
      const id = ++counter;
      scheduled.set(id, { callback, at: time + interval });
      return id;
    },
    clearTimeout(id) { scheduled.delete(id); },
  };
  function advance(ms) {
    time += ms;
    for (const [id, timer] of scheduled) {
      if (timer.at <= time) {
        scheduled.delete(id);
        timer.callback();
      }
    }
  }
  return { visibilityTarget, scheduled, advance, timers, now: () => time };
}

test("notifications poll at 60 seconds while sports keep their 30 seconds cadence", () => {
  assert.equal(NOTIFICATION_POLL_INTERVAL_MS, 60000);
  assert.equal(SPORTS_POLL_INTERVAL_MS, 30000);
});

test("visible polling starts immediately, schedules exactly one next request and stops cleanly", async () => {
  const env = setup();
  let calls = 0;
  const poller = startVisiblePolling(() => calls++, { ...env, intervalMs: NOTIFICATION_POLL_INTERVAL_MS });
  await flush();
  assert.equal(calls, 1);
  assert.equal(env.scheduled.size, 1);
  env.advance(59999);
  await flush();
  assert.equal(calls, 1);
  env.advance(1);
  await flush();
  assert.equal(calls, 2);
  poller.stop();
  assert.equal(env.scheduled.size, 0);
  env.advance(120000);
  await flush();
  assert.equal(calls, 2);
});

test("hidden pages use no polling and refresh immediately on actual visibility changes", async () => {
  const env = setup("hidden");
  const calls = [];
  const poller = startVisiblePolling((signal) => calls.push(signal), { ...env, intervalMs: SPORTS_POLL_INTERVAL_MS });
  await flush();
  assert.equal(calls.length, 0);
  assert.equal(env.scheduled.size, 0);
  env.advance(180000);
  poller.refresh();
  await flush();
  assert.equal(calls.length, 0);
  env.visibilityTarget.set("visible");
  await flush();
  assert.equal(calls.length, 1);
  env.visibilityTarget.set("visible");
  await flush();
  assert.equal(calls.length, 1);
  env.visibilityTarget.set("hidden");
  assert.equal(env.scheduled.size, 0);
  env.advance(180000);
  await flush();
  assert.equal(calls.length, 1);
  env.visibilityTarget.set("visible");
  await flush();
  assert.equal(calls.length, 2);
  assert.equal(env.scheduled.size, 1);
  poller.stop();
  env.visibilityTarget.set("hidden");
  env.visibilityTarget.set("visible");
  await flush();
  assert.equal(calls.length, 2);
});

test("in-flight polls do not overlap and hidden responses cannot alter the new timer", async () => {
  const env = setup();
  const calls = [];
  const poller = startVisiblePolling((signal) => new Promise(resolve => calls.push({ signal, resolve })), { ...env, intervalMs: 1000 });
  await flush();
  poller.refresh();
  env.advance(5000);
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(env.scheduled.size, 0);
  env.visibilityTarget.set("hidden");
  assert.equal(calls[0].signal.aborted, true);
  env.visibilityTarget.set("visible");
  await flush();
  assert.equal(calls.length, 2);
  calls[0].resolve();
  await flush();
  assert.equal(env.scheduled.size, 0);
  calls[1].resolve();
  await flush();
  assert.equal(env.scheduled.size, 1);
  env.advance(1000);
  await flush();
  assert.equal(calls.length, 3);
  poller.stop();
  assert.equal(calls[2].signal.aborted, true);
  calls[2].resolve();
  await flush();
  assert.equal(env.scheduled.size, 0);
});

test("panel opening refresh respects min age, resets cadence and recovers from request failures", async () => {
  const env = setup();
  let calls = 0;
  const poller = startVisiblePolling(() => {
    calls++;
    if (calls === 2) throw new Error("offline");
  }, { ...env, intervalMs: NOTIFICATION_POLL_INTERVAL_MS });
  await flush();
  poller.refresh(PANEL_REFRESH_MIN_AGE_MS);
  await flush();
  assert.equal(calls, 1);
  env.advance(PANEL_REFRESH_MIN_AGE_MS);
  poller.refresh(PANEL_REFRESH_MIN_AGE_MS);
  await flush();
  assert.equal(calls, 2);
  assert.equal(env.scheduled.size, 1);
  env.advance(NOTIFICATION_POLL_INTERVAL_MS - 1);
  await flush();
  assert.equal(calls, 2);
  env.advance(1);
  await flush();
  assert.equal(calls, 3);
  poller.stop();
});

test("notification and sports entry points use visibility-aware polling and abort guards", () => {
  const navbar = readFileSync(new URL("../components/navbar/Navbar.js", import.meta.url), "utf8");
  const sports = readFileSync(new URL("../components/home/LiveSportsSection.js", import.meta.url), "utf8");
  assert.match(navbar, /intervalMs: NOTIFICATION_POLL_INTERVAL_MS/);
  assert.match(navbar, /\[notificationUserId\]/);
  assert.match(navbar, /refresh\(PANEL_REFRESH_MIN_AGE_MS\)/);
  assert.match(navbar, /if \(!signal\.aborted.*localStorage/);
  assert.match(navbar, /version === notificationVersionRef\.current/);
  assert.match(sports, /intervalMs: SPORTS_POLL_INTERVAL_MS/);
  assert.match(sports, /fetch\("\/api\/sports\/live", \{ signal \}\)/);
  assert.match(sports, /if \(!signal\.aborted/);
});
