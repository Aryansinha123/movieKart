"use client";

import { useState } from "react";
import Image from "next/image";
import CollectionArtwork from "./CollectionArtwork";
import { Upload, Wand2, X } from "lucide-react";
import { BANNER_GRADIENTS, THEME_COLORS } from "@/lib/collectionConstants";

function readOptimizedImage(file, onChange) {
  const reader = new FileReader();
  reader.onerror = () => alert("Unable to read this image.");
  reader.onload = () => {
    const original = reader.result?.toString() || "";
    const img = new window.Image();
    img.onerror = () => alert("Unable to open this image.");
    img.onload = () => {
      const scale = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        onChange(original);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const compressed = canvas.toDataURL("image/webp", 0.86);
      onChange(compressed.length < original.length ? compressed : original);
    };
    img.src = original;
  };
  reader.readAsDataURL(file);
}
export default function CollectionBannerEditor({
  bannerUrl,
  defaultBannerUrl = "",
  allowCover = true,
  coverUrl,
  bannerStyle = {},
  onBannerUrlChange,
  onCoverUrlChange,
  onBannerStyleChange,
  onAutoGenerate,
  movies = [],
}) {
  const [tab, setTab] = useState("banner");
  const [movieQuery, setMovieQuery] = useState("");
  const [movieResults, setMovieResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const availableMovies = (movieResults ?? movies).filter((movie) => movie?.backdrop_path || movie?.poster_path);

  async function searchMovieBanners() {
    if (!movieQuery.trim() || searching) return;
    setSearching(true);
    setSearchError("");
    try {
      const response = await fetch("/api/movies/search?query=" + encodeURIComponent(movieQuery.trim()));
      if (!response.ok) throw new Error("Search failed");
      const data = await response.json();
      setMovieResults(Array.isArray(data) ? data.filter((movie) => movie?.media_type !== "person").slice(0, 20) : []);
    } catch {
      setSearchError("Unable to search. Please try again.");
    } finally {
      setSearching(false);
    }
  }

  function chooseMovieBanner(movie) {
    const path = movie.backdrop_path || movie.poster_path;
    if (!path) return;
    onBannerUrlChange("https://image.tmdb.org/t/p/w1280" + path);
    onBannerStyleChange({ ...bannerStyle, autoGenerate: false });
  }

  function handleBannerUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      alert("Choose a JPG, PNG or WebP image.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      alert("Please select an image smaller than 2MB.");
      return;
    }
    readOptimizedImage(file, onBannerUrlChange);
  }

  function handleCoverUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      alert("Please select an image smaller than 2MB.");
      return;
    }
    readOptimizedImage(file, onCoverUrlChange);
  }

  const gradientClass = BANNER_GRADIENTS.find((g) => g.id === bannerStyle.gradient)?.class;

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-950/60 p-5 space-y-4">
      <div className="flex gap-2">
        {(allowCover ? ["banner", "cover", "style"] : ["banner", "style"]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              tab === t ? "bg-purple-600 text-white" : "bg-zinc-800 text-zinc-400 hover:text-white"
            }`}
          >
            {t === "banner" ? "Banner" : t === "cover" ? "Cover" : "Theme"}
          </button>
        ))}
      </div>

      {tab === "banner" && (
        <div className="space-y-3">
          <div className="relative h-32 rounded-xl overflow-hidden border border-zinc-800">
            {(bannerUrl || defaultBannerUrl) ? (
              <CollectionArtwork src={bannerUrl || defaultBannerUrl} alt="Banner preview" sizes="450px" />
            ) : gradientClass ? (
              <div className={`absolute inset-0 bg-gradient-to-br ${gradientClass}`} />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-zinc-800 to-zinc-900" />
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold transition-colors">
              <Upload size={14} />
              Upload Banner
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleBannerUpload} className="hidden" />
            </label>
            {onAutoGenerate && movies.length > 0 && (
              <button
                onClick={onAutoGenerate}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-purple-600/80 hover:bg-purple-600 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Wand2 size={14} />
                Auto-generate from posters
              </button>
            )}
            {bannerUrl && (
              <button
                onClick={() => onBannerUrlChange("")}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-red-500/20 text-xs text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
              >
                <X size={14} />
                Use default
              </button>
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs text-zinc-400 font-semibold">Choose any movie banner</p>
            <div className="flex gap-2">
              <input value={movieQuery} onChange={(e) => setMovieQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); searchMovieBanners(); } }}
                placeholder="Search any movie..."
                className="min-w-0 flex-1 p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-sm text-white" />
              <button type="button" disabled={searching || !movieQuery.trim()} onClick={searchMovieBanners}
                className="px-3 rounded-lg bg-purple-600 text-sm font-semibold disabled:opacity-50">
                {searching ? "Searching..." : "Search"}
              </button>
            </div>
            {searchError && <p role="alert" className="text-xs text-red-400">{searchError}</p>}
            {movieResults !== null && (
              <button type="button" onClick={() => { setMovieResults(null); setMovieQuery(""); setSearchError(""); }}
                className="text-xs text-purple-400">Show collection movies</button>
            )}
            {availableMovies.length > 0 ? (
              <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto">
                {availableMovies.map((movie) => {
                  const image = "https://image.tmdb.org/t/p/w300" + (movie.backdrop_path || movie.poster_path);
                  const selected = bannerUrl === "https://image.tmdb.org/t/p/w1280" + (movie.backdrop_path || movie.poster_path);
                  return (
                    <button type="button" key={movie.id} onClick={() => chooseMovieBanner(movie)} aria-pressed={selected}
                      className={"text-left rounded-lg overflow-hidden border " + (selected ? "border-purple-400" : "border-zinc-800")}>
                      <div className="relative h-16"><Image src={image} alt="" fill className="object-contain bg-zinc-950" sizes="160px" /></div>
                      <span className="block truncate p-1.5 text-xs">{movie.title || movie.name}</span>
                    </button>
                  );
                })}
              </div>
            ) : movieResults !== null && <p className="text-xs text-zinc-500">No matching movie images found.</p>}
          </div>
          <input
            type="text"
            value={bannerUrl?.startsWith("data:") ? "" : bannerUrl || ""}
            onChange={(e) => onBannerUrlChange(e.target.value)}
            placeholder="Or paste banner image URL..."
            className="w-full p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-sm outline-none focus:border-purple-500/50"
          />
        </div>
      )}

      {tab === "cover" && (
        <div className="space-y-3">
          <div className="relative w-24 h-32 rounded-xl overflow-hidden border border-zinc-800 mx-auto">
            {coverUrl ? (
              <Image src={coverUrl} alt="Cover preview" fill className="object-contain bg-zinc-950" sizes="96px" />
            ) : (
              <div className="absolute inset-0 bg-zinc-800 flex items-center justify-center text-zinc-600 text-xs">
                No cover
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2 justify-center">
            <label className="cursor-pointer inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold">
              <Upload size={14} />
              Upload Cover
              <input type="file" accept="image/*" onChange={handleCoverUpload} className="hidden" />
            </label>
            {coverUrl && (
              <button
                onClick={() => onCoverUrlChange("")}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-zinc-800 text-xs text-zinc-400 hover:text-red-400 cursor-pointer"
              >
                <X size={14} />
                Clear
              </button>
            )}
          </div>
          <input
            type="text"
            value={coverUrl?.startsWith("data:") ? "" : coverUrl || ""}
            onChange={(e) => onCoverUrlChange(e.target.value)}
            placeholder="Or paste cover image URL..."
            className="w-full p-2.5 rounded-lg bg-zinc-900 border border-zinc-800 text-white text-sm outline-none focus:border-purple-500/50"
          />
        </div>
      )}

      {tab === "style" && (
        <div className="space-y-4">
          <div>
            <p className="text-xs text-zinc-500 mb-2 font-semibold uppercase tracking-wider">Gradient Background</p>
            <div className="grid grid-cols-3 gap-2">
              {BANNER_GRADIENTS.map((g) => (
                <button
                  key={g.id}
                  onClick={() =>
                    onBannerStyleChange({ ...bannerStyle, gradient: g.id, autoGenerate: false })
                  }
                  className={`h-12 rounded-lg bg-gradient-to-br ${g.class} border-2 transition-all cursor-pointer ${
                    bannerStyle.gradient === g.id ? "border-white scale-105" : "border-transparent hover:border-white/30"
                  }`}
                  title={g.label}
                />
              ))}
            </div>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-2 font-semibold uppercase tracking-wider">Theme Color</p>
            <div className="flex flex-wrap gap-2">
              {THEME_COLORS.map((color) => (
                <button
                  key={color}
                  onClick={() => onBannerStyleChange({ ...bannerStyle, themeColor: color })}
                  className={`w-8 h-8 rounded-full border-2 transition-all cursor-pointer ${
                    bannerStyle.themeColor === color ? "border-white scale-110" : "border-transparent hover:border-white/30"
                  }`}
                  style={{ backgroundColor: color }}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
