"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { getPushUnavailableReason, preparePushRegistration, withTimeout } from "@/lib/push-support.mjs";

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const rawData = window.atob((base64String + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(rawData, (character) => character.charCodeAt(0));
}

async function pushApi(method, body) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Please log in to manage push notifications.");
  const res = await withTimeout(fetch("/api/push/subscribe", {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  }), "Notification server did not respond. Please retry.");
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.success) throw new Error(data?.message || "Could not sync notification settings.");
  return data;
}

export function usePushNotification() {
  const [permission, setPermission] = useState("default");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [unavailableReason, setUnavailableReason] = useState("");
  const [setupError, setSetupError] = useState("");
  const preparedRef = useRef(null);
  const workingRef = useRef(false);
  const checkIdRef = useRef(0);

  const refreshPushStatus = useCallback(async () => {
    if (workingRef.current) return;
    const checkId = ++checkIdRef.current;
    setChecking(true);
    setSetupError("");
    preparedRef.current = null;
    const reason = getPushUnavailableReason(window, navigator);
    setUnavailableReason(reason);
    const currentPermission = "Notification" in window ? Notification.permission : "default";
    setPermission(currentPermission);
    if (reason || currentPermission === "denied") {
      setIsSubscribed(false);
      setChecking(false);
      return;
    }
    try {
      // Prewarm registration and key so subscribing can run from a direct user click.
      const [registration, response] = await Promise.all([
        preparePushRegistration(navigator.serviceWorker),
        withTimeout(fetch("/api/push/vapid-public-key", { cache: "no-store" }), "Notification configuration could not be loaded."),
      ]);
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success || !data.publicKey) {
        throw new Error(data?.message || "Push notifications are not configured on the server.");
      }
      const key = urlBase64ToUint8Array(data.publicKey);
      const subscription = await registration.pushManager.getSubscription();
      const status = subscription && currentPermission === "granted"
        ? await pushApi("POST", { action: "status", endpoint: subscription.endpoint })
        : { subscribed: false };
      if (checkId !== checkIdRef.current) return;
      preparedRef.current = { registration, key, subscription };
      setIsSubscribed(status.subscribed === true);
    } catch (err) {
      if (checkId !== checkIdRef.current) return;
      setIsSubscribed(false);
      setSetupError(err.message || "Could not prepare push notifications. Please retry.");
    } finally {
      if (checkId === checkIdRef.current) setChecking(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let permissionStatus;
    const onVisibility = () => { if (!document.hidden) refreshPushStatus(); };
    const refresh = () => { if (active) refreshPushStatus(); };
    Promise.resolve().then(refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisibility);
    // Update a previously blocked toggle after the user changes its permission.
    if (navigator.permissions?.query) {
      navigator.permissions.query({ name: "notifications" }).then((status) => {
        if (!active) return;
        permissionStatus = status;
        status.addEventListener("change", refresh);
      }).catch(() => {});
    }
    return () => {
      active = false;
      checkIdRef.current++;
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisibility);
      permissionStatus?.removeEventListener("change", refresh);
    };
  }, [refreshPushStatus]);

  async function enablePush() {
    if (workingRef.current) return false;
    const reason = getPushUnavailableReason(window, navigator);
    if (reason) { toast.error(reason); return false; }
    if (!localStorage.getItem("token")) { toast.error("Please log in to enable push notifications."); return false; }
    const prepared = preparedRef.current;
    if (!prepared) {
      toast.error("Notification setup is not ready. Retry when it finishes.");
      return false;
    }

    workingRef.current = true;
    checkIdRef.current++;
    setLoading(true);
    let subscription = prepared.subscription;
    let newlyCreated = false;
    try {
      // Only ask for permission in this explicitly clicked action.
      const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        toast.error(perm === "denied" ? "Notification permission is blocked in your device or browser settings." : "Notification permission was not granted.");
        return false;
      }
      if (!subscription) {
        subscription = await prepared.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: prepared.key,
        });
        newlyCreated = true;
      }
      await pushApi("POST", { subscription: subscription.toJSON() });
      preparedRef.current = { ...prepared, subscription };
      setIsSubscribed(true);
      toast.success("Push notifications enabled on this device!");
      return true;
    } catch (err) {
      // Never leave a newly-created local subscription claiming to be enabled if the server save failed.
      if (newlyCreated && subscription) {
        try { await subscription.unsubscribe(); } catch {}
        preparedRef.current = { ...prepared, subscription: null };
      }
      setIsSubscribed(false);
      toast.error(err.message || "Error enabling push notifications.");
      return false;
    } finally {
      workingRef.current = false;
      setLoading(false);
      setChecking(false);
    }
  }

  async function disablePush() {
    if (workingRef.current) return false;
    workingRef.current = true;
    checkIdRef.current++;
    setLoading(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager?.getSubscription();
      if (subscription) {
        // Send this device's endpoint only, never the account-wide delete.
        await pushApi("DELETE", { endpoint: subscription.endpoint });
        try { await subscription.unsubscribe(); } catch {}
      }
      if (preparedRef.current) preparedRef.current = { ...preparedRef.current, subscription: null };
      setIsSubscribed(false);
      toast.success("Push notifications disabled on this device.");
      return true;
    } catch (err) {
      toast.error(err.message || "Error disabling push notifications.");
      return false;
    } finally {
      workingRef.current = false;
      setLoading(false);
      setChecking(false);
    }
  }

  async function sendTestPush(payload = {}) {
    try {
      const token = localStorage.getItem("token");
      const res = await fetch("/api/push/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        toast.success(data.message || "Test notification sent!");
        return true;
      }
      toast.error(data.message || "Test push failed.");
      return false;
    } catch {
      toast.error("Failed to trigger test push.");
      return false;
    }
  }

  return { permission, isSubscribed, loading, checking, unavailableReason, setupError,
    enablePush, disablePush, sendTestPush, refreshPushStatus };
}

export default function PushNotificationRegister() {
  useEffect(() => {
    if (typeof window !== "undefined" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return null;
}
