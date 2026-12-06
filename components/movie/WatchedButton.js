"use client";

import { toast } from "react-hot-toast";

export default function WatchedButton({ movieId, onSuccess, className, children }) {
  async function markWatched(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    // Optimistic UI feedback
    onSuccess?.();
    toast.success("Added to watched movies!");
    window.dispatchEvent(new Event("user-stats-update"));

    try {
      const res = await fetch("/api/watched", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ movieId }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        toast.error(data?.message || "Failed to mark as watched.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to mark as watched.");
    }
  }

  return (
    <button
      type="button"
      onClick={markWatched}
      className={className || "w-full mt-3 bg-emerald-600/90 hover:bg-emerald-600 active:scale-95 px-4 py-2 rounded-lg text-sm font-semibold transition-all"}
    >
      {children || "Watched"}
    </button>
  );
}
