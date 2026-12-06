"use client";
import { toast } from "react-hot-toast";

export default function WatchlistButton({ movieId, className, children }) {
  async function addToWatchlist(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    // Optimistic UI feedback
    toast.success("Added to Watchlist");
    window.dispatchEvent(new Event("user-stats-update"));

    try {
      const res = await fetch("/api/watchlist", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ movieId }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        toast.error(data?.message || "Failed to add to Watchlist");
      }
    } catch {
      toast.error("Network error while updating Watchlist");
    }
  }

  return (
    <button
      type="button"
      onClick={addToWatchlist}
      className={className || "bg-red-500 px-6 py-3 rounded-lg font-semibold hover:bg-red-600 active:scale-95 transition-all"}
    >
      {children || "+ Watchlist"}
    </button>
  );
}
