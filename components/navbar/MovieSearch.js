"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, Film, User, Clock, Library, Music, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { getMovieUrl, getPersonUrl } from "@/utils/slugify";
import { useRecentSearches } from "@/components/providers/RecentSearchesProvider";
import RecentSearchesPanel from "@/components/movie/RecentSearchesPanel";
import useSearchPopup from "@/components/movie/useSearchPopup";

export default function MovieSearch() {
  const router = useRouter();
  const { recentSearches, addSearch } = useRecentSearches();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [collections, setCollections] = useState([]);
  const [songs, setSongs] = useState([]);
  const [users, setUsers] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [placeholder, setPlaceholder] = useState("Search movies...");
  const containerRef = useRef(null);
  const debounceRef = useRef(null);
  const panelRef = useRef(null);
  const inputRef = useRef(null);
  useSearchPopup(open, panelRef, containerRef, setOpen);

  // Typewriter animated placeholder
  useEffect(() => {
    if (query) return;
    const phrases = [
      "Search movies...",
      "Search songs...",
      "Search your fav actor...",
      "Search friends...",
      "Search TV shows...",
    ];
    let phraseIdx = 0;
    let charIdx = 0;
    let isDeleting = false;
    let timeoutId;

    const tick = () => {
      const current = phrases[phraseIdx];
      if (!isDeleting) {
        charIdx++;
        setPlaceholder(current.slice(0, charIdx));
        if (charIdx === current.length) {
          isDeleting = true;
          timeoutId = setTimeout(tick, 1400);
          return;
        }
        timeoutId = setTimeout(tick, 65);
      } else {
        charIdx--;
        setPlaceholder(current.slice(0, charIdx));
        if (charIdx === 0) {
          isDeleting = false;
          phraseIdx = (phraseIdx + 1) % phrases.length;
          timeoutId = setTimeout(tick, 300);
          return;
        }
        timeoutId = setTimeout(tick, 35);
      }
    };

    timeoutId = setTimeout(tick, 400);
    return () => clearTimeout(timeoutId);
  }, [query]);

  // Close on outside click
  useEffect(() => {
    function handleClick(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  // Debounced search
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (query.trim().length < 2) {
      setResults([]);
      setCollections([]);
      setSongs([]);
      setUsers([]);
      return;
    }

    const controller = new AbortController();
    const { signal } = controller;

    debounceRef.current = setTimeout(async () => {
      setLoading(true);
      const q = encodeURIComponent(query.trim());

      // Fire all 4 searches in parallel and update UI independently as each resolves
      fetch(`/api/movies/search?query=${q}`, { signal })
        .then((r) => r.json())
        .then((data) => {
          setResults(Array.isArray(data) ? data : []);
        })
        .catch((err) => {
          if (err.name !== "AbortError") setResults([]);
        })
        .finally(() => setLoading(false));

      fetch(`/api/curated-collections?search=${q}`, { signal })
        .then((r) => r.json())
        .then((data) => {
          setCollections(Array.isArray(data?.collections) ? data.collections.slice(0, 3) : []);
        })
        .catch((err) => {
          if (err.name !== "AbortError") setCollections([]);
        });

      fetch(`/api/search/songs?query=${q}`, { signal })
        .then((r) => r.json())
        .then((data) => {
          setSongs(Array.isArray(data?.songs) ? data.songs.slice(0, 4) : []);
        })
        .catch((err) => {
          if (err.name !== "AbortError") setSongs([]);
        });

      fetch(`/api/users/search?query=${q}`, { signal })
        .then((r) => r.json())
        .then((data) => {
          setUsers(Array.isArray(data?.users) ? data.users.slice(0, 3) : []);
        })
        .catch((err) => {
          if (err.name !== "AbortError") setUsers([]);
        });
    }, 150);

    return () => {
      controller.abort();
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query]);

  function handleSelect(m) {
    setOpen(false);
    if (query.trim()) {
      addSearch(query.trim());
    } else {
      addSearch(m.title || m.name);
    }
    setQuery("");
    setResults([]);
    setCollections([]);
    if (m.media_type === "person") {
      router.push(getPersonUrl(m.id, m.title));
    } else {
      console.log(`[Client-MovieSearch] Clicked Movie ID: ${m.id}, Title: "${m.title}"`);
      router.push(getMovieUrl(m.id, m.title));
    }
  }

  function handleSelectRecent(q) {
    setQuery(q);
    addSearch(q);
  }

  const matchingRecents = query.trim().length >= 2
    ? (recentSearches || []).filter(item =>
        item.query.toLowerCase().includes(query.toLowerCase())
      ).slice(0, 3)
    : [];

  const showSuggestions = query.trim().length >= 2;
  const hasResults = results.length > 0 || collections.length > 0 || songs.length > 0 || users.length > 0 || matchingRecents.length > 0;

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-2 bg-zinc-800/80 border border-zinc-700 rounded-lg px-3 py-1.5 focus-within:border-cyan-500/50 focus-within:ring-1 focus-within:ring-cyan-500/25 transition-all">
        <Search size={14} className="text-zinc-500 flex-shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && query.trim()) {
              addSearch(query.trim());
            }
          }}
          placeholder={placeholder}
          className="bg-transparent text-sm text-white placeholder-zinc-500 outline-none min-w-0 w-24 focus:w-28 sm:w-36 lg:focus:w-48 transition-all duration-300"
        />
        {open && (
          <button
            type="button"
            aria-label="Close search"
            onClick={() => {
              setOpen(false);
              inputRef.current?.blur();
            }}
            className="lg:hidden flex items-center justify-center text-zinc-400 hover:text-white shrink-0 p-1"
          >
            <X size={16} />
          </button>
        )}
        {loading && (
          <div className="w-3.5 h-3.5 border-2 border-zinc-600 border-t-cyan-500 rounded-full animate-spin flex-shrink-0" />
        )}
      </div>

      {/* Dropdown Overlay */}
      {open && (
        <div ref={panelRef} className="movie-search-popup custom-scrollbar fixed inset-x-4 top-16 lg:inset-x-auto lg:absolute lg:top-full lg:right-0 lg:mt-2 w-auto lg:w-screen lg:max-w-[400px] bg-zinc-950/95 border border-zinc-850 rounded-2xl shadow-2xl shadow-black/90 backdrop-blur-xl z-[100] p-4 space-y-4">
          
          {/* Case 1: Empty Search Input (or < 2 characters typed) -> Show Recent & Popular Searches */}
          {!showSuggestions && (
            <RecentSearchesPanel
              onSelectQuery={handleSelectRecent}
            />
          )}

          {/* Case 2: User is Typing & Has Suggestions */}
          {showSuggestions && hasResults && (
            <div className="space-y-4">
              
              {/* Matching Recent Searches */}
              {matchingRecents.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Matching Searches</h4>
                  <div className="grid gap-1">
                    {matchingRecents.map((item, idx) => (
                      <button
                        key={`${item.query}-${idx}`}
                        onClick={() => handleSelectRecent(item.query)}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-zinc-900 transition-colors text-left text-sm text-zinc-300 hover:text-white"
                      >
                        <Clock size={12} className="text-zinc-500" />
                        <span>{item.query}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Movie & TV Show Suggestions */}
              {results.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Movies & Shows</h4>
                  <div className="grid gap-1.5 pr-1">
                    {results.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => handleSelect(m)}
                        className="w-full flex items-center gap-3 px-2 py-1.5 hover:bg-zinc-900 rounded-xl transition-colors text-left"
                      >
                        <div className="w-8 h-11 rounded bg-zinc-850 flex items-center justify-center text-xs text-white overflow-hidden flex-shrink-0">
                          {m.poster_path ? (
                            <Image
                              src={`https://image.tmdb.org/t/p/w92${m.poster_path}`}
                              alt={m.title}
                              width={32}
                              height={44}
                              className="w-full h-full object-cover"
                            />
                          ) : m.media_type === "person" ? (
                            <User size={14} className="text-zinc-650" />
                          ) : (
                            <Film size={14} className="text-zinc-650" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white truncate hover:text-cyan-400 transition-colors">
                            {m.title}
                          </p>
                          <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                            {m.media_type === "person"
                              ? (m.known_for_department || "Person")
                              : (m.release_date ? m.release_date.split("-")[0] : "N/A")}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Songs & Soundtracks Suggestions */}
              {songs.length > 0 && (
                <div className="space-y-2 border-t border-zinc-900 pt-3">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Songs &amp; Soundtracks</h4>
                  <div className="grid gap-1">
                    {songs.map((song, idx) => (
                      <Link
                        key={`${song.movieId}-${song.trackTitle}-${idx}`}
                        href={`${getMovieUrl(song.movieId, song.movieTitle)}#soundtrack`}
                        onClick={() => {
                          addSearch(query.trim() || song.trackTitle);
                          setOpen(false);
                          setQuery("");
                        }}
                        className="w-full flex items-center gap-3 px-2 py-1.5 hover:bg-zinc-900 rounded-xl transition-colors text-left"
                      >
                        <div className="w-8 h-8 rounded bg-indigo-950/60 border border-indigo-500/30 flex items-center justify-center shrink-0 overflow-hidden">
                          {song.coverUrl ? (
                            <Image
                              src={song.coverUrl}
                              alt={song.trackTitle}
                              width={32}
                              height={32}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Music size={14} className="text-indigo-400" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-white truncate">
                            {song.trackTitle}
                          </p>
                          <p className="text-[10px] text-indigo-300 truncate">
                            From {song.movieTitle} {song.artists ? `• ${song.artists}` : ""}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Users Suggestions */}
              {users.length > 0 && (
                <div className="space-y-2 border-t border-zinc-900 pt-3">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Users</h4>
                  <div className="grid gap-1">
                    {users.map((u) => (
                      <Link
                        key={u._id || u.username}
                        href={`/profile/${u.username}`}
                        onClick={() => {
                          addSearch(query.trim() || u.username);
                          setOpen(false);
                          setQuery("");
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-zinc-900 transition-colors text-left text-sm text-zinc-300 hover:text-white"
                      >
                        <User size={13} className="text-cyan-400 shrink-0" />
                        <span className="truncate font-medium">@{u.username}</span>
                        {u.name && (
                          <span className="text-[11px] text-zinc-500 truncate">{u.name}</span>
                        )}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Collections Suggestions */}
              {collections.length > 0 && (
                <div className="space-y-2 border-t border-zinc-900 pt-3">
                  <h4 className="text-[10px] font-bold uppercase tracking-wider text-zinc-500">Collections</h4>
                  <div className="grid gap-1">
                    {collections.map((col) => (
                      <Link
                        key={col.slug}
                        href={`/collections/${col.slug}`}
                        onClick={() => {
                          addSearch(query.trim() || col.title);
                          setOpen(false);
                          setQuery("");
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-zinc-900 transition-colors text-left text-sm text-zinc-300 hover:text-white"
                      >
                        <Library size={12} className="text-purple-400" />
                        <span className="truncate">{col.title}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}

          {/* Case 3: Typing Suggestions, but NO RESULTS found -> Show No Results, plus Fallback Searches */}
          {showSuggestions && !hasResults && !loading && (
            <div className="space-y-4">
              <div className="text-center py-2 text-sm text-zinc-500">
                No results found for <span className="text-zinc-300 font-semibold">"{query}"</span>
              </div>
              <div className="border-t border-zinc-900 pt-4">
                <RecentSearchesPanel
                  onSelectQuery={handleSelectRecent}
                />
              </div>
            </div>
          )}

        </div>
      )}
    </div>
  );
}

