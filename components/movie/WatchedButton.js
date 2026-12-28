"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Check } from "lucide-react";
import { useUserMovies } from "@/components/providers/UserProvider";

export default function WatchedButton({ movieId, onSuccess, className, children }) {
  const { watchedIds, refreshStats } = useUserMovies() || {};
  const [optimisticState, setOptimisticState] = useState(null);

  const isWatched =
    optimisticState !== null ? optimisticState : Boolean(watchedIds?.has(Number(movieId)));

  async function toggleWatched(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    const nextState = !isWatched;
    setOptimisticState(nextState);
    if (nextState) onSuccess?.();
    toast.success(nextState ? "Added to watched movies!" : "Removed from watched movies");

    try {
      const res = await fetch("/api/watched", {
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
        toast.error(data?.message || "Failed to update watched status.");
      } else {
        if (refreshStats) await refreshStats();
        else window.dispatchEvent(new Event("user-stats-update"));
        setOptimisticState(null);
      }
    } catch (err) {
      setOptimisticState(null);
      toast.error(err?.message || "Failed to update watched status.");
    }
  }

  return (
    <button
      type="button"
      onClick={toggleWatched}
      className={`${
        className ||
        "w-full mt-3 bg-emerald-600/90 hover:bg-emerald-600 active:scale-95 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
      } ${
        isWatched
          ? "!bg-emerald-600 !border-emerald-400/50 text-white shadow-lg shadow-emerald-500/20"
          : ""
      }`}
    >
      {children ? (
        children
      ) : isWatched ? (
        <span className="inline-flex items-center gap-2">
          <Check size={18} strokeWidth={3} />
          Watched
        </span>
      ) : (
        "Watched"
      )}
    </button>
  );
}
