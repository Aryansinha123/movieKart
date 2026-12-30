// Browser capability checks and bounded service-worker activation (no permission prompts).
export function getPushUnavailableReason(win, nav) {
  if (!win.isSecureContext) return "Push notifications require a secure HTTPS connection.";
  if ("Notification" in win && typeof win.Notification.requestPermission === "function" &&
      "PushManager" in win && "serviceWorker" in nav) return "";
  const appleMobile = /iPhone|iPad|iPod/i.test(nav.userAgent || "") ||
    (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  const standalone = nav.standalone === true || win.matchMedia?.("(display-mode: standalone)")?.matches;
  if (appleMobile && !standalone) {
    return "On iPhone or iPad, add MovieKart to your Home Screen as a web app, then open it there to enable push notifications (iOS 16.4+).";
  }
  return "This browser does not support Web Push. Try a supported mobile browser or installed web app and allow notifications.";
}

export async function withTimeout(promise, message, timeoutMs = 10000) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(message)), timeoutMs); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function preparePushRegistration(serviceWorker, timeoutMs = 10000) {
  const registration = await withTimeout(
    serviceWorker.register("/sw.js"),
    "Could not register the notification service worker. Retry when connected.",
    timeoutMs
  );
  const active = registration.active ? registration : await withTimeout(
    serviceWorker.ready,
    "Notification service worker is not ready. Retry in a moment.",
    timeoutMs
  );
  if (!active.pushManager) throw new Error("Web Push is unavailable in this browser.");
  return active;
}
