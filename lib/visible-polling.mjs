export const NOTIFICATION_POLL_INTERVAL_MS = 60_000;
export const SPORTS_POLL_INTERVAL_MS = 30_000;
export const PANEL_REFRESH_MIN_AGE_MS = 5_000;

/** Schedule a single, non-overlapping request only while the page is visible.
 * A caller can refresh on demand without creating a second in-flight request.
 */
export function startVisiblePolling(task, {
  intervalMs,
  visibilityTarget = document,
  timers = globalThis,
  now = Date.now,
} = {}) {
  let timeout = null;
  let active = null;
  let stopped = false;
  let lastStartedAt = -Infinity;

  const isVisible = () => visibilityTarget.visibilityState !== "hidden";

  function clearTimer() {
    if (timeout !== null) timers.clearTimeout(timeout);
    timeout = null;
  }

  function pause() {
    clearTimer();
    const previous = active;
    active = null;
    previous?.abort();
  }

  function schedule() {
    clearTimer();
    if (!stopped && isVisible()) {
      timeout = timers.setTimeout(() => refresh(), intervalMs);
    }
  }

  function refresh(minAgeMs = 0) {
    if (stopped || !isVisible() || active || now() - lastStartedAt < minAgeMs) return;
    clearTimer();
    const controller = new AbortController();
    active = controller;
    lastStartedAt = now();
    Promise.resolve().then(() => {
      if (!controller.signal.aborted) return task(controller.signal);
    }).catch(() => {
      // Polling must recover on the next interval if a request fails.
    }).finally(() => {
      if (active !== controller) return;
      active = null;
      schedule();
    });
  }

  let wasVisible = isVisible();
  function onVisibilityChange() {
    const visible = isVisible();
    if (visible === wasVisible) return;
    wasVisible = visible;
    if (visible) refresh();
    else pause();
  }

  visibilityTarget.addEventListener("visibilitychange", onVisibilityChange);
  refresh();

  return {
    refresh,
    stop() {
      stopped = true;
      visibilityTarget.removeEventListener("visibilitychange", onVisibilityChange);
      pause();
    },
  };
}
