"use client";

import { Search, X } from "lucide-react";

export default function FloatingCollectionSearch({ value, onChange }) {
  return (
    <div role="search" aria-label="Search this collection" className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4 pointer-events-none">
      <div className="pointer-events-auto relative w-full max-w-lg rounded-full border border-zinc-700 bg-zinc-950/95 shadow-2xl shadow-black/60 backdrop-blur-xl focus-within:border-purple-400">
        <Search size={19} aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-zinc-400" />
        <input
          type="text"
          aria-label="Search movies and series in this collection"
          placeholder="Search movies or series..."
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Escape") onChange(""); }}
          className="w-full rounded-full bg-transparent px-12 py-3.5 text-base text-white placeholder:text-zinc-400 outline-none"
        />
        {value && (
          <button type="button" aria-label="Clear collection search" onClick={() => onChange("")} className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-white focus-visible:ring-2 focus-visible:ring-purple-400">
            <X size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
