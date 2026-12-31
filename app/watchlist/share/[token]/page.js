"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import { getMovieUrl } from "@/utils/slugify";
import { getImagePath } from "@/utils/imagePath";
import { isWatchlistShareToken } from "@/lib/watchlist-share-client.mjs";

const PAGE_SIZE = 24;
export default function SharedWatchlistPage() {
  const { token } = useParams();
  const [ids, setIds] = useState(null);
  const [movies, setMovies] = useState([]);
  const [loaded, setLoaded] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [batchError, setBatchError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setIds(null); setMovies([]); setLoaded(0); setError(""); setBatchError(""); setLoading(false);
    if (!isWatchlistShareToken(token)) { setError("This watchlist link is unavailable."); return; }
    fetch(`/api/watchlist/shared/${token}`, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load watchlist.");
        if (!controller.signal.aborted) setIds(data.ids);
      }).catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [token]);

  async function loadMore(list, offset, signal) {
    setLoading(true); setBatchError("");
    try {
      const nextIds = list.slice(offset, offset + PAGE_SIZE);
      const response = await fetch("/api/movies/batch", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: nextIds }), signal,
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error("Unable to load titles. Try again.");
      if (!signal?.aborted) {
        setMovies(previous => offset === 0 ? data.movies : [...previous, ...data.movies]);
        setLoaded(offset + nextIds.length);
      }
    } catch (e) { if (!signal?.aborted) setBatchError(e.message); }
    finally { if (!signal?.aborted) setLoading(false); }
  }

  useEffect(() => {
    if (!ids?.length) return;
    const controller = new AbortController();
    loadMore(ids, 0, controller.signal);
    return () => controller.abort();
  }, [ids]);

  return <main className="min-h-screen bg-black text-white px-4 sm:px-8 py-10 max-w-6xl mx-auto">
    <div className="mb-8">
      <Link href="/" className="text-sm text-zinc-400 hover:text-white">Back to Home</Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-widest text-purple-400">Shared watchlist · Read-only</p>
      <h1 className="mt-2 text-3xl sm:text-4xl font-bold">Watchlist</h1>
      <p className="mt-2 text-zinc-400">Movies and series shared by a MovieKart user. {ids && `${ids.length} titles`}</p>
    </div>
    {error ? <p role="alert" className="rounded-xl border border-zinc-800 p-6 text-zinc-300">{error}</p> : ids === null ? <p role="status" className="text-zinc-400">Loading watchlist…</p> : ids.length === 0 ? <p className="rounded-xl border border-zinc-800 p-6 text-zinc-400">This watchlist is empty.</p> : <>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-6">
        {movies.map(movie => <Link key={movie.id} href={getMovieUrl(movie.id, movie.title)} prefetch={false} className="rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900 hover:border-purple-500 transition-colors">
          {movie.poster_path ? <Image src={getImagePath(movie.poster_path)} alt="" width={500} height={750} sizes="(max-width: 640px) 45vw, (max-width: 1024px) 30vw, 18vw" className="w-full aspect-[2/3] object-cover" /> : <div className="aspect-[2/3] bg-zinc-800 grid place-items-center text-zinc-500">No poster</div>}
          <div className="p-3"><h2 className="font-semibold break-words">{movie.title || movie.name}</h2><p className="text-xs text-zinc-400 mt-1">{Number(movie.id) < 0 ? "Series" : "Movie"}</p></div>
        </Link>)}
      </div>
      {loading && <p role="status" className="mt-6 text-zinc-400">Loading titles…</p>}
      {batchError && <p role="alert" className="mt-6 text-red-300">{batchError}</p>}
      {!loading && loaded < ids.length && <button type="button" onClick={() => loadMore(ids, loaded)} className="mt-6 rounded-lg bg-zinc-900 border border-zinc-700 px-5 py-3">{batchError ? "Retry" : "Load more"}</button>}
      {!loading && loaded === ids.length && movies.length < ids.length && <p className="mt-6 text-zinc-400 text-sm">Some title details are currently unavailable.</p>}
    </>}
  </main>;
}
