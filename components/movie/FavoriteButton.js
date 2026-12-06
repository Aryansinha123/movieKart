"use client";

import { toast } from "react-hot-toast";

export default function FavoriteButton({ movieId, onSuccess, className, children }) {
  async function toggleFavorite(e) {
    e?.preventDefault?.();
    e?.stopPropagation?.();

    const token = localStorage.getItem("token");
    if (!token) {
      toast.error("Please login first");
      return;
    }

    // Optimistic UI feedback
    onSuccess?.();
    toast.success("Added to Favorites ❤️");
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
        toast.error(data?.message || "Failed to add to favorites.");
      }
    } catch (err) {
      toast.error(err?.message || "Failed to add to favorites.");
    }
  }

  return (
    <button
      type="button"
      onClick={toggleFavorite}
      className={className || "bg-pink-600 hover:bg-pink-700 active:scale-95 px-6 py-3 rounded-lg font-semibold transition-all"}
    >
      {children || "♥ Favorite"}
    </button>
  );
}
