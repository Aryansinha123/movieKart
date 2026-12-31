"use client";

import { useEffect, useRef, useState } from "react";
import { Share2, Copy, Lock } from "lucide-react";

export default function WatchlistShare({ token }) {
  const [shareToken, setShareToken] = useState(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const inputRef = useRef(null);
  const url = shareToken && typeof window !== "undefined" ? `${window.location.origin}/watchlist/share/${shareToken}` : "";

  useEffect(() => {
    if (!open || !token) return;
    const controller = new AbortController();
    setLoading(true);
    setMessage("");
    fetch("/api/watchlist/share", { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: controller.signal })
      .then(async response => {
        const data = await response.json();
        if (!response.ok || !data.success) throw new Error(data.message || "Unable to load link.");
        if (!controller.signal.aborted) setShareToken(data.token);
      })
      .catch(error => { if (!controller.signal.aborted) setMessage(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [open, token]);

  async function changeShare(method) {
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch("/api/watchlist/share", { method, headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.message || "Unable to update sharing.");
      setShareToken(data.token);
      setMessage(method === "DELETE" ? "Sharing disabled. The previous link no longer works." : "Link created. Copy it to share your watchlist.");
    } catch (error) { setMessage(error.message); }
    finally { setLoading(false); }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Link copied!");
    } catch {
      inputRef.current?.focus();
      inputRef.current?.select();
      setMessage("Select and copy the link manually.");
    }
  }

  if (!token) return null;
  return (
    <section className="mt-5">
      <button type="button" onClick={() => setOpen(value => !value)} aria-expanded={open} className="inline-flex items-center gap-2 rounded-lg border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-semibold hover:border-purple-500 transition-colors">
        <Share2 size={16} /> Share Watchlist
      </button>
      {open && <div className="mt-3 max-w-xl rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
        <p className="text-sm text-zinc-300">Anyone with the link can view your current watchlist, including future changes. This link does not include your other account activity. You can disable sharing anytime.</p>
        {shareToken ? <>
          <div className="flex flex-col sm:flex-row gap-2">
            <input ref={inputRef} aria-label="Watchlist share link" value={url} readOnly className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-black px-3 py-2 text-sm text-zinc-200" />
            <button type="button" disabled={loading} onClick={copyLink} className="inline-flex items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold disabled:opacity-50"><Copy size={15}/> Copy link</button>
          </div>
          <button type="button" disabled={loading} onClick={() => changeShare("DELETE")} className="inline-flex items-center gap-2 text-sm text-red-300 hover:text-red-200 disabled:opacity-50"><Lock size={14}/> Disable sharing</button>
        </> : <button type="button" disabled={loading} onClick={() => changeShare("POST")} className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold disabled:opacity-50">{loading ? "Loading…" : "Create share link"}</button>}
        {message && <p role="status" className="text-sm text-zinc-300">{message}</p>}
      </div>}
    </section>
  );
}
