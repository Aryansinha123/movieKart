"use client";

import { useState } from "react";
import { toast } from "react-hot-toast";
import { Heart } from "lucide-react";
import { useUserMovies } from "@/components/providers/UserProvider";

export default function FavoriteButton({ movieId, onSuccess, className, children }) {
  const { favoriteIds } = useUserMovies() || {};
  const [optimisticFavorite, setOptimisticFavorite] = useState(false);

  const isFavorite = optimisticFavorite || Boolean(favoriteIds?.has(Number(movieId)));

  async function toggleFavorite(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    setOptimisticFavorite(true);
    onSuccess?.();
    toast.success(isFavorite ? "Already in Favorites ❤️" : "Added to Favorites ❤️");
    window.dispatchEvent(new Event("user-stats-update"));

    try {
      const res = await fetch("/api/favorites", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ movieId }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        setOptimisticFavorite(false);
        toast.error(data?.message || "Failed to add to favorites.");
      }
    } catch (err) {
      setOptimisticFavorite(false);
      toast.error(err?.message || "Failed to add to favorites.");
    }
  }

  return (
    <button
      type="button"
      onClick={toggleFavorite}
      className={`${
        className ||
        "bg-pink-600 hover:bg-pink-700 active:scale-95 px-6 py-3 rounded-lg font-semibold transition-all"
      } ${
        isFavorite
          ? "!bg-pink-600 !border-pink-400/60 text-white shadow-lg shadow-pink-500/25"
          : ""
      }`}
    >
      {isFavorite ? (
        <span className="inline-flex items-center gap-2">
          <Heart size={18} fill="currentColor" />
          Favorited
        </span>
      ) : (
        children || "♥ Favorite"
      )}
    </button>
  );
}
