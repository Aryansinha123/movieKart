"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Bookmark, Check } from "lucide-react";
import { useUserMovies } from "@/components/providers/UserProvider";

export default function WatchlistButton({ movieId, className, children }) {
  const { watchlistIds } = useUserMovies() || {};
  const [optimisticState, setOptimisticState] = useState(null);

  const isInWatchlist =
    optimisticState !== null ? optimisticState : Boolean(watchlistIds?.has(Number(movieId)));

  async function toggleWatchlist(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    const nextState = !isInWatchlist;
    setOptimisticState(nextState);
    toast.success(nextState ? "Added to Watchlist" : "Removed from Watchlist");

    try {
      const res = await fetch("/api/watchlist", {
        method: nextState ? "POST" : "DELETE",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ movieId }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setOptimisticState(null);
        toast.error(data?.message || "Failed to update Watchlist");
      } else {
        window.dispatchEvent(new Event("user-stats-update"));
      }
    } catch {
      setOptimisticState(null);
      toast.error("Network error while updating Watchlist");
    }
  }

  return (
    <button
      type="button"
      onClick={toggleWatchlist}
      className={`${
        className ||
        "px-6 py-3 rounded-xl font-bold text-sm active:scale-95 transition-all flex items-center gap-2 border bg-red-500 hover:bg-red-600 border-red-400/30 text-white"
      } ${
        isInWatchlist
          ? "!bg-emerald-600 !border-emerald-400/60 text-white shadow-lg shadow-emerald-500/25"
          : ""
      }`}
    >
      {children ? (
        children
      ) : isInWatchlist ? (
        <>
          <Check size={18} />
          In Watchlist
        </>
      ) : (
        <>
          <Bookmark size={18} />
          + Watchlist
        </>
      )}
    </button>
  );
}
