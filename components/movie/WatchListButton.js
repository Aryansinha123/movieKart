"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Bookmark, Check } from "lucide-react";
import { useUserMovies } from "@/components/providers/UserProvider";

export default function WatchlistButton({ movieId, className, children }) {
  const { watchlistIds } = useUserMovies() || {};
  const [optimisticAdded, setOptimisticAdded] = useState(false);

  const isInWatchlist = optimisticAdded || Boolean(watchlistIds?.has(Number(movieId)));

  async function addToWatchlist(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    setOptimisticAdded(true);
    toast.success(isInWatchlist ? "Already in Watchlist" : "Added to Watchlist");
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
        setOptimisticAdded(false);
        toast.error(data?.message || "Failed to add to Watchlist");
      }
    } catch {
      setOptimisticAdded(false);
      toast.error("Network error while updating Watchlist");
    }
  }

  return (
    <button
      type="button"
      onClick={addToWatchlist}
      className={
        className ||
        `px-6 py-3 rounded-xl font-bold text-sm active:scale-95 transition-all flex items-center gap-2 border ${
          isInWatchlist
            ? "bg-emerald-600/90 hover:bg-emerald-600 border-emerald-500/40 text-white"
            : "bg-red-500 hover:bg-red-600 border-red-400/30 text-white"
        }`
      }
    >
      {isInWatchlist ? (
        <>
          <Check size={18} />
          In Watchlist
        </>
      ) : (
        children || (
          <>
            <Bookmark size={18} />
            + Watchlist
          </>
        )
      )}
    </button>
  );
}
