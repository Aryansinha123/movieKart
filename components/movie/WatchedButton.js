"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Check } from "lucide-react";
import { useUserMovies } from "@/components/providers/UserProvider";

export default function WatchedButton({ movieId, onSuccess, className, children }) {
  const { watchedIds } = useUserMovies() || {};
  const [optimisticWatched, setOptimisticWatched] = useState(false);

  const isWatched = optimisticWatched || Boolean(watchedIds?.has(Number(movieId)));

  async function markWatched(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    setOptimisticWatched(true);
    onSuccess?.();
    toast.success(isWatched ? "Already marked as watched" : "Added to watched movies!");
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
        setOptimisticWatched(false);
        toast.error(data?.message || "Failed to mark as watched.");
      }
    } catch (err) {
      setOptimisticWatched(false);
      toast.error(err?.message || "Failed to mark as watched.");
    }
  }

  return (
    <button
      type="button"
      onClick={markWatched}
      className={`${
        className ||
        "w-full mt-3 bg-emerald-600/90 hover:bg-emerald-600 active:scale-95 px-4 py-2 rounded-lg text-sm font-semibold transition-all"
      } ${
        isWatched
          ? "!bg-emerald-600 !border-emerald-400/50 text-white shadow-lg shadow-emerald-500/20"
          : ""
      }`}
    >
      {isWatched ? (
        <span className="inline-flex items-center gap-2">
          <Check size={18} strokeWidth={3} />
          Watched
        </span>
      ) : (
        children || "Watched"
      )}
    </button>
  );
}
