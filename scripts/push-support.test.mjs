import { test } from "node:test";
import assert from "node:assert/strict";
import { getPushUnavailableReason, preparePushRegistration, withTimeout } from "../lib/push-support.mjs";

const supported = {
  isSecureContext: true,
  Notification: { requestPermission() { throw new Error("Do not prompt in capability checks"); } },
  PushManager: class {},
};

test("feature detection allows a supported secure mobile browser without prompting", () => {
  assert.equal(getPushUnavailableReason(supported, { serviceWorker: {}, userAgent: "Android" }), "");
  assert.match(getPushUnavailableReason({ ...supported, isSecureContext: false }, { serviceWorker: {} }), /HTTPS/);
});

test("iOS without Web Push explains the installed Home Screen app requirement", () => {
  assert.match(getPushUnavailableReason({ isSecureContext: true, matchMedia: () => ({ matches: false }) }, { userAgent: "iPhone" }), /Home Screen/);
  assert.match(getPushUnavailableReason({ isSecureContext: true }, { userAgent: "iPad", standalone: true }), /does not support Web Push/);
  assert.match(getPushUnavailableReason({ isSecureContext: true }, { userAgent: "Android" }), /does not support Web Push/);
});

test("preparation waits until the service worker is active before returning", async () => {
  const api = { pushManager: {}, active: true };
  let registered = false;
  let ready;
  const active = new Promise(resolve => { ready = resolve; });
  const worker = { register: async (path) => { assert.equal(path, "/sw.js"); registered = true; return { active: null }; }, ready: active };
  const preparing = preparePushRegistration(worker, 100);
  await new Promise(resolve => setTimeout(resolve, 1));
  assert.equal(registered, true);
  ready(api);
  assert.equal(await preparing, api);
});

test("service worker preparation fails boundedly, including unsupported push manager", async () => {
  const never = new Promise(() => {});
  await assert.rejects(preparePushRegistration({ register: async () => ({ active: null }), ready: never }, 10), /not ready/);
  await assert.rejects(preparePushRegistration({ register: async () => ({ active: true }) }, 10), /unavailable/);
  await assert.rejects(withTimeout(never, "retry", 10), /retry/);
});


import { readFile } from "node:fs/promises";
test("push device controls and all test notifications live only in Edit Profile notifications", async () => {
  const navbar = await readFile(new URL("../components/navbar/Navbar.js", import.meta.url), "utf8");
  const settings = await readFile(new URL("../app/settings/page.js", import.meta.url), "utf8");
  assert.doesNotMatch(navbar, /mobile-push-toggle|mobile-test-push|usePushNotification|sendTestPush/);
  assert.match(navbar, /Edit Profile/);
  assert.match(navbar, /Notifications Panel/);
  assert.match(settings, /Disable Push on This Device/);
  assert.match(settings, /Enable Push Notifications/);
  assert.match(settings, /Send Test Notification/);
  for (const type of ['new_movie','trending','recommended','new_release']) assert.match(settings, new RegExp(`sendTestPush\\(\\{ type: "${type}" \\}\\)`));
});
