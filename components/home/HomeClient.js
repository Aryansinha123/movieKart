"use client";

import React, { useEffect, useState, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  Brain,
  Users,
  Gem,
  TrendingUp,
  Film,
  Loader2,
  Star,
  Eye,
  Heart,
  Clapperboard,
  Clock,
  Wand2,
  Search,
} from "lucide-react";

import HeroCarousel from "@/components/home/HeroCarousel";
import TrendingMovies from "@/components/movie/TrendingMovies";
import SearchBar from "@/components/movie/SearchBar";
import MovieCard from "@/components/movie/MovieCard";
import NewReleases from "@/components/movie/NewReleases";
import UpcomingMovies from "@/components/movie/UpcomingMovies";
import MoodDiscoverySection from "@/components/home/MoodDiscoverySection";
import { toast } from "react-hot-toast";
import { resumeEpisodeHash } from "@/lib/continue-watching.mjs";
import { carouselScrollTarget } from "@/lib/carousel-scroll.mjs";
import { homeResponseCache } from "@/lib/home-response-cache.mjs";
import { getMovieUrl } from "@/utils/slugify";
import { useUserMovies } from "@/components/providers/UserProvider";
import { fetchMovieBatchMap, missingActivityMovieIds } from "@/lib/movie-batch.mjs";

function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token");
}

// ─── Section Header ──────────────────────────────────
function SectionHeader({ icon: Icon, title, subtitle, gradient }) {
  return (
    <div className="flex items-center gap-3 mb-6">
      <div
        className={`w-10 h-10 rounded-xl flex items-center justify-center ${gradient}`}
      >
        <Icon size={20} className="text-white" />
      </div>
      <div>
        <h2 className="text-xl font-bold text-white">{title}</h2>
        {subtitle && (
          <p className="text-sm text-zinc-500 mt-0.5">{subtitle}</p>
        )}
      </div>
    </div>
  );
}

// ─── Carousel Row ──────────────────────────
function HorizontalCarousel({ children, label, compact = false }) {
  const scrollRef = useRef(null);

  const scroll = (direction) => {
    const row = scrollRef.current;
    if (!row) return;
    const target = carouselScrollTarget(row, direction);
    if (target !== null) row.scrollTo({ left: target, behavior: "smooth" });
  };

  return (
    <div className="group/row relative -mx-6 px-6 sm:mx-0 sm:px-0 min-w-0">
      <button
        type="button"
        aria-label={`Scroll ${label} left`}
        onClick={() => scroll("left")}
        className="absolute left-0 top-1/2 -translate-y-1/2 z-10 p-2 bg-black/60 hover:bg-black/90 text-white rounded-r-xl border border-zinc-700/50 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 transition-opacity hidden sm:block"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
      </button>
      <div
        ref={scrollRef}
        className={`flex min-w-0 overflow-x-auto snap-x snap-mandatory ${compact ? "gap-4 pb-4" : "gap-6 pb-6 pt-2"}`}
        style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
      >
        {children}
      </div>
      <button
        type="button"
        aria-label={`Scroll ${label} right`}
        onClick={() => scroll("right")}
        className="absolute right-0 top-1/2 -translate-y-1/2 z-10 p-2 bg-black/60 hover:bg-black/90 text-white rounded-l-xl border border-zinc-700/50 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 transition-opacity hidden sm:block"
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
      </button>
    </div>
  );
}

function MovieRow({ movies }) {
  const { notInterestedIds } = useUserMovies() || { notInterestedIds: new Set() };
  const seenIds = new Set();
  const visibleMovies = (movies || []).filter((m) => {
    const id = Number(m.id);
    if (seenIds.has(id)) return false;
    seenIds.add(id);
    return !notInterestedIds.has(id);
  });

  if (!visibleMovies.length) {
    return (
      <div className="bg-zinc-900/30 rounded-xl p-6 border border-zinc-800/50 text-zinc-500 text-sm text-center">
        No recommendations yet. Watch more movies to unlock!
      </div>
    );
  }
  return (
    <HorizontalCarousel label="movie recommendations">
      {visibleMovies.map((movie) => (
        <div key={movie.id} className="w-[45vw] sm:w-[240px] md:w-[260px] flex-shrink-0 snap-start">
          <MovieCard movie={movie} />
        </div>
      ))}
    </HorizontalCarousel>
  );
}
// ─── Taste Profile Visualization ─────────────────────
function TasteProfileCard({ tasteProfile }) {
  if (!tasteProfile) return null;

  const {
    favoriteGenres = [],
    preferredEras = [],
    averageRating,
    totalMoviesWatched,
    totalReviews,
    ratingDistribution = {},
    preferredRuntime,
    favoriteActors = [],
    favoriteDirectors = [],
  } = tasteProfile;

  const maxRating = Math.max(...Object.values(ratingDistribution), 1);

  return (
    <motion.div
      initial={{ opacity: 0, y: 30 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="rounded-2xl border border-zinc-800/50 bg-gradient-to-br from-zinc-900/80 via-zinc-900/60 to-purple-900/10 p-6 backdrop-blur-sm"
    >
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center">
          <Brain size={20} className="text-white" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-white">Your Taste DNA</h2>
          <p className="text-sm text-zinc-500">
            AI-analyzed from {totalMoviesWatched} movies & {totalReviews} reviews
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Favorite Genres */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-zinc-400 flex items-center gap-2">
            <Film size={14} /> Favorite Genres
          </h3>
          <div className="space-y-2">
            {favoriteGenres.map((genre, i) => (
              <div key={genre.id} className="flex items-center gap-3">
                <span className="text-xs text-zinc-500 w-4">{i + 1}.</span>
                <div className="flex-1 bg-zinc-800/50 rounded-full h-6 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{
                      width: `${(genre.count / (favoriteGenres[0]?.count || 1)) * 100}%`,
                    }}
                    transition={{ delay: 0.2 + i * 0.1, duration: 0.6 }}
                    className="h-full rounded-full bg-gradient-to-r from-purple-500 to-fuchsia-500 flex items-center px-3"
                  >
                    <span className="text-xs font-medium text-white whitespace-nowrap">
                      {genre.name}
                    </span>
                  </motion.div>
                </div>
                <span className="text-xs text-zinc-500 w-6 text-right">
                  {genre.count}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Rating Distribution */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-zinc-400 flex items-center gap-2">
            <Star size={14} /> Rating Patterns
          </h3>
          {averageRating && (
            <div className="flex items-baseline gap-2 mb-2">
              <span className="text-3xl font-bold text-amber-400">
                {averageRating}
              </span>
              <span className="text-sm text-zinc-500">avg rating</span>
            </div>
          )}
          <div className="flex items-end gap-2 h-20">
            {[1, 2, 3, 4, 5].map((rating) => (
              <div
                key={rating}
                className="flex-1 flex flex-col items-center gap-1"
              >
                <motion.div
                  initial={{ height: 0 }}
                  animate={{
                    height: `${((ratingDistribution[rating] || 0) / maxRating) * 64}px`,
                  }}
                  transition={{ delay: 0.3 + rating * 0.1, duration: 0.5 }}
                  className="w-full rounded-t-md bg-gradient-to-t from-amber-600 to-amber-400"
                  style={{ minHeight: ratingDistribution[rating] > 0 ? "4px" : "0px" }}
                />
                <span className="text-xs text-zinc-500">{rating}★</span>
              </div>
            ))}
          </div>
        </div>

        {/* Preferred Eras & Runtime */}
        <div className="space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-zinc-400 flex items-center gap-2 mb-2">
              <Clock size={14} /> Preferred Eras
            </h3>
            <div className="flex flex-wrap gap-2">
              {preferredEras.map((era) => (
                <span
                  key={era.decade}
                  className="px-3 py-1.5 rounded-full bg-zinc-800/60 border border-zinc-700/50 text-xs font-medium text-zinc-300"
                >
                  {era.decade}s
                  <span className="text-zinc-500 ml-1">({era.count})</span>
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-zinc-400 flex items-center gap-2 mb-2">
              <Clapperboard size={14} /> Runtime Preference
            </h3>
            <span className="px-3 py-1.5 rounded-full bg-gradient-to-r from-purple-500/20 to-fuchsia-500/20 border border-purple-500/20 text-xs font-medium text-purple-300 capitalize">
              {preferredRuntime === "short"
                ? "Under 90min"
                : preferredRuntime === "medium"
                  ? "90-120min"
                  : preferredRuntime === "long"
                    ? "120-150min"
                    : "150min+ Epics"}
            </span>
          </div>

          {/* Fav Actors */}
          {favoriteActors.length > 0 && (
            <div>
              <h3 className="text-sm font-semibold text-zinc-400 flex items-center gap-2 mb-2">
                <Heart size={14} /> Favorite Actors
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {favoriteActors.slice(0, 5).map((actor) => (
                  <span
                    key={actor.name}
                    className="px-2 py-1 rounded-md bg-zinc-800/60 text-xs text-zinc-300"
                  >
                    {actor.name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );
}

// ─── Similar Users Section ───────────────────────────
function SimilarUsersSection() {
  const [similarUsers, setSimilarUsers] = useState([]);
  const [suggestedToFollow, setSuggestedToFollow] = useState([]);
  const [loading, setLoading] = useState(true);
  const [followingMap, setFollowingMap] = useState({});

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const res = await fetch("/api/similar-users", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        if (data.success) {
          setSimilarUsers(data.similarUsers || []);
          setSuggestedToFollow(data.suggestedToFollow || []);
          const map = {};
          for (const u of [...(data.similarUsers || []), ...(data.suggestedToFollow || [])]) {
            map[u._id] = u.isFollowing;
          }
          setFollowingMap(map);
        }
      } catch (e) {
        console.error("Failed to load similar users", e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  async function handleFollow(userId) {
    const token = getToken();
    if (!token) return;
    try {
      const res = await fetch("/api/follow", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ targetUserId: userId }),
      });
      const data = await res.json();
      if (data.success) {
        setFollowingMap((prev) => ({ ...prev, [userId]: data.following }));
      }
    } catch (e) {
      console.error("Follow error", e);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-zinc-500" />
      </div>
    );
  }

  const allUsers = [...similarUsers];
  const existingIds = new Set(similarUsers.map((u) => u._id));
  for (const u of suggestedToFollow) {
    if (!existingIds.has(u._id)) allUsers.push(u);
  }

  if (allUsers.length === 0) {
    return (
      <div className="bg-zinc-900/30 rounded-xl p-6 border border-zinc-800/50 text-zinc-500 text-sm text-center">
        Not enough data yet. Watch and review more movies to find your movie soulmates!
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {similarUsers.length > 0 && (
        <div>
          <SectionHeader
            icon={Users}
            title="Users With Similar Taste"
            subtitle="These users love the same movies you do"
            gradient="bg-gradient-to-br from-cyan-500 to-blue-500"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {similarUsers.map((user, i) => (
              <UserSimilarityCard
                key={user._id}
                user={user}
                index={i}
                isFollowing={followingMap[user._id]}
                onFollow={handleFollow}
              />
            ))}
          </div>
        </div>
      )}

      {suggestedToFollow.length > 0 && (
        <div>
          <SectionHeader
            icon={Heart}
            title="Suggested People To Follow"
            subtitle="Based on taste compatibility"
            gradient="bg-gradient-to-br from-rose-500 to-pink-500"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {suggestedToFollow.map((user, i) => (
              <UserSimilarityCard
                key={user._id}
                user={user}
                index={i}
                isFollowing={followingMap[user._id]}
                onFollow={handleFollow}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function UserSimilarityCard({ user, index, isFollowing, onFollow }) {
  const matchPercent =
    typeof user.compatibilityPercent === "number"
      ? user.compatibilityPercent
      : Math.round((user.similarity?.overall || 0) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.08, duration: 0.3 }}
      className="rounded-xl border border-zinc-800/50 bg-zinc-900/40 p-4 hover:border-cyan-500/20 transition-all duration-300 hover:shadow-lg hover:shadow-cyan-500/5"
    >
      <div className="flex items-start gap-4">
        <Link href={`/profile/${user.username}`}>
          <div className="w-14 h-14 rounded-full bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center text-xl font-bold text-white overflow-hidden flex-shrink-0">
            {user.avatar ? (
              <Image
                src={user.avatar}
                alt={user.username}
                width={56}
                height={56}
                className="w-full h-full object-cover"
              />
            ) : (
              user.username?.charAt(0).toUpperCase()
            )}
          </div>
        </Link>

        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <Link href={`/profile/${user.username}`}>
              <p className="font-bold text-white hover:text-cyan-400 transition-colors truncate">
                {user.username}
              </p>
            </Link>
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20">
              <Sparkles size={12} className="text-cyan-400" />
              <span className="text-xs font-bold text-cyan-400">
                {matchPercent}%
              </span>
            </div>
          </div>

          <p className="text-xs text-zinc-500 mt-0.5 truncate">
            {user.bio || `${user.watchedCount} movies watched`}
          </p>
          {Array.isArray(user.sharedGenres) && user.sharedGenres.length > 0 ? (
            <p className="text-[11px] text-zinc-500 mt-1 truncate">
              Shared genres: {user.sharedGenres.slice(0, 3).join(", ")}
            </p>
          ) : null}

          <div className="mt-2 flex gap-2">
            {user.similarity?.watched > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                🎬 {Math.round(user.similarity.watched * 100)}%
              </span>
            )}
            {user.similarity?.ratings > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                ⭐ {Math.round(user.similarity.ratings * 100)}%
              </span>
            )}
            {user.similarity?.genres > 0 && (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-400">
                🎭 {Math.round(user.similarity.genres * 100)}%
              </span>
            )}
          </div>

          <button
            onClick={() => onFollow(user._id)}
            className={`mt-3 w-full px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-200 ${
              isFollowing
                ? "bg-zinc-700 text-zinc-300 hover:bg-zinc-600"
                : "bg-gradient-to-r from-cyan-500 to-blue-500 text-white hover:from-cyan-600 hover:to-blue-600 shadow-md shadow-cyan-500/20"
            }`}
          >
            {isFollowing ? "Following" : "Follow"}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Friends Activity Feed ───────────────────────────
function FriendsActivityFeed() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [movieMap, setMovieMap] = useState({});
  const movieMapRef = useRef({});

  useEffect(() => {
    async function fetchFeed() {
      const token = getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch("/api/feed", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => null);
        if (data?.success) {
          setActivities(data.activities);
        }
      } catch (error) {
        console.error("Failed to load feed", error);
      } finally {
        setLoading(false);
      }
    }
    fetchFeed();
  }, []);

  useEffect(() => {
    const missing = missingActivityMovieIds(activities, movieMapRef.current);
    if (!missing.length) return;

    const controller = new AbortController();
    fetchMovieBatchMap(missing, { signal: controller.signal })
      .then((batchMap) => {
        if (controller.signal.aborted) return;
        const next = { ...movieMapRef.current, ...batchMap };
        movieMapRef.current = next;
        setMovieMap(next);
      })
      .catch((error) => {
        if (!controller.signal.aborted && error?.name !== "AbortError") {
          console.error("Failed to hydrate feed movies", error);
        }
      });

    return () => controller.abort();
  }, [activities]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-zinc-500" />
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="bg-zinc-900/30 rounded-xl p-8 border border-zinc-800 text-center text-zinc-400">
        <p>No recent activity from your friends.</p>
        <p className="mt-2 text-sm text-zinc-500">Follow more users to see their activity here!</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {activities.map((activity) => (
        <div key={activity._id} className="bg-zinc-900/80 rounded-xl p-6 border border-zinc-800 flex gap-4 transition-transform hover:-translate-y-1">
          <Link href={`/profile/${activity.username}`}>
            <div className="w-12 h-12 rounded-full overflow-hidden bg-gradient-to-br from-cyan-500 to-blue-600 flex-shrink-0 flex items-center justify-center text-xl font-bold text-white">
              {activity.userAvatar ? (
                <Image
                  src={activity.userAvatar}
                  alt={activity.username}
                  width={48}
                  height={48}
                  className="w-full h-full object-cover"
                />
              ) : (
                activity.username.charAt(0).toUpperCase()
              )}
            </div>
          </Link>
          <div className="flex-1 min-w-0">
            <div className="text-zinc-300 mb-2 text-sm">
              <Link href={`/profile/${activity.username}`} className="font-bold text-white hover:text-cyan-400">
                {activity.username}
              </Link>{" "}
              {activity.type === "collection_add" && "added a movie to a collection "}
              {activity.type === "review" && "reviewed "}
              {activity.type === "watchlist_add" && "added a movie to their watchlist."}
              {activity.type === "watched_add" && "marked a movie as watched."}
              
              {activity.type === "collection_add" && activity.meta?.collectionName && (
                <span className="font-semibold italic">{activity.meta.collectionName}</span>
              )}
            </div>

            <Link
              href={getMovieUrl(activity.movieId, movieMap?.[activity.movieId]?.title)}
              className="mt-3 block rounded-xl border border-zinc-800/80 bg-zinc-950/40 hover:bg-zinc-900/60 transition-colors overflow-hidden group"
            >
              <div className="flex gap-4 p-4">
                <div className="w-[72px] h-[108px] rounded-lg bg-zinc-800 overflow-hidden flex-shrink-0">
                  {movieMap?.[activity.movieId]?.poster_path ? (
                    <Image
                      src={`https://image.tmdb.org/t/p/w300${movieMap[activity.movieId].poster_path}`}
                      alt={movieMap[activity.movieId].title || `Movie`}
                      width={144}
                      height={216}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                      No Image
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 py-1">
                  <p className="text-white font-bold text-lg truncate group-hover:text-cyan-400 transition-colors">
                    {movieMap?.[activity.movieId]?.title || "Loading movie..."}
                  </p>
                  <div className="mt-1 flex items-center gap-3 text-sm text-zinc-400">
                    {movieMap?.[activity.movieId]?.release_date ? (
                      <span>{movieMap[activity.movieId].release_date.substring(0,4)}</span>
                    ) : null}
                    {movieMap?.[activity.movieId]?.vote_average ? (
                      <span className="flex items-center gap-1 text-amber-400">
                        <Star size={12} fill="currentColor" /> {Number(movieMap[activity.movieId].vote_average).toFixed(1)}
                      </span>
                    ) : null}
                  </div>
                  {activity.type === "review" && activity.meta?.comment ? (
                    <p className="mt-3 text-sm text-zinc-300 italic line-clamp-2">
                      “{activity.meta.comment}”
                    </p>
                  ) : null}
                </div>
              </div>
            </Link>
            
            {activity.type === "review" && activity.meta?.comment && (
              <div className="mt-3 bg-zinc-900 p-4 rounded-xl italic text-zinc-300 border-l-4 border-cyan-500">
                "{activity.meta.comment}"
                <div className="mt-2 font-bold text-cyan-400 text-sm">Rating: {activity.meta.rating} / 5</div>
              </div>
            )}

            <div className="mt-4 text-xs text-zinc-500">
              {new Date(activity.createdAt).toLocaleDateString()} at {new Date(activity.createdAt).toLocaleTimeString()}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function ContinueWatching() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    let active = true;
    let controller;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      const token = getToken();
      if (!token || token === "null" || token === "undefined") {
        setItems([]);
        return;
      }
      try {
        const response = await fetch("/api/continue-watching", {
          cache: "no-store",
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        const data = await response.json();
        if (active && getToken() === token) {
          setItems(response.ok && data.success ? data.items || [] : []);
        }
      } catch (error) {
        if (active && error.name !== "AbortError") setItems([]);
      }
    }

    load();
    window.addEventListener("focus", load);
    window.addEventListener("user-stats-update", load);
    return () => {
      active = false;
      controller?.abort();
      window.removeEventListener("focus", load);
      window.removeEventListener("user-stats-update", load);
    };
  }, []);

  if (!items.length) return null;

  return (
    <section aria-label="Continue Watching">
      <SectionHeader
        icon={Clock}
        title="Continue Watching"
        subtitle="Pick up where you left off"
        gradient="bg-gradient-to-br from-indigo-500 to-purple-500"
      />
      <HorizontalCarousel label="Continue Watching" compact>
        {items.map((item) => {
          const artwork = item.backdrop_path || item.poster_path;
          const percent = item.legacy ? null : Math.round((item.watchedEpisodes / item.totalEpisodes) * 100);
          return (
            <Link
              key={item.id}
              href={`${getMovieUrl(item.id, item.title)}${resumeEpisodeHash(item.seasonNumber, item.episodeNumber)}`}
              scroll={false}
              className="group w-[76vw] sm:w-[320px] max-w-[320px] flex-shrink-0 snap-start overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/60 hover:border-purple-500/50 transition-colors"
              aria-label={`Continue ${item.title}, Season ${item.seasonNumber}, Episode ${item.episodeNumber}`}
            >
              <div className="relative aspect-video overflow-hidden bg-zinc-800">
                {artwork ? (
                  <Image
                    src={`https://image.tmdb.org/t/p/w780${artwork}`}
                    alt=""
                    fill
                    sizes="(max-width: 640px) 76vw, 320px"
                    className="object-cover group-hover:scale-105 transition-transform"
                  />
                ) : (
                  <Film className="absolute inset-0 m-auto text-zinc-500" size={40} />
                )}
              </div>
              <div className="p-4 space-y-2">
                <h3 className="font-semibold text-white break-words">{item.title}</h3>
                {item.lastWatched && (
                  <p className="text-xs font-medium text-zinc-300">
                    {item.lastWatched.dated ? "Last watched" : "Last saved"}: Season {item.lastWatched.seasonNumber}, Episode {item.lastWatched.episodeNumber}
                  </p>
                )}
                <p className="text-sm font-medium text-purple-300">
                  Next: Season {item.seasonNumber}, Episode {item.episodeNumber}
                </p>
                {item.legacy ? (
                  <p className="text-xs text-zinc-400">New season released since your last watched mark</p>
                ) : (<>
                <div
                  role="progressbar"
                  aria-label="Episodes watched"
                  aria-valuenow={item.watchedEpisodes}
                  aria-valuemin={0}
                  aria-valuemax={item.totalEpisodes}
                  className="h-1.5 bg-zinc-700 rounded-full overflow-hidden"
                >
                  <div className="h-full bg-gradient-to-r from-indigo-500 to-purple-500" style={{ width: `${percent}%` }} />
                </div>
                <p className="text-xs text-zinc-400">{item.watchedEpisodes} of {item.totalEpisodes} episodes watched</p>
                </>)}
              </div>
            </Link>
          );
        })}
      </HorizontalCarousel>
    </section>
  );
}
export default function HomeClient() {
  const [mounted, setMounted] = useState(false);
  const [activeTab, setActiveTab] = useState("recommendations");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailedTaste, setDetailedTaste] = useState(null);
  const [tasteLoading, setTasteLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    let active = true;
    let requestVersion = 0;
    const validToken = () => {
      const token = getToken();
      return token && token !== "null" && token !== "undefined" ? token : null;
    };

    async function refresh() {
      const token = validToken();
      const version = ++requestVersion;
      setIsAuthenticated(!!token);
      if (!token) {
        homeResponseCache.clear();
        setData(null);
        setDetailedTaste(null);
        setLoading(false);
        setTasteLoading(false);
        return;
      }
      const isCurrent = () => active && validToken() === token && requestVersion === version;
      async function loadResource(resource, endpoint, setValue, setBusy, transform) {
        const cached = homeResponseCache.read(token, resource);
        // Render cached data immediately, including while revalidating stale data.
        setValue(cached ? cached.value : null);
        setBusy(!cached);
        if (cached?.fresh) return;
        try {
          const result = await homeResponseCache.load(token, resource, async () => {
            const res = await fetch(endpoint, {
              cache: "no-store",
              headers: { Authorization: `Bearer ${token}` },
            });
            const json = await res.json();
            if (!res.ok || !json.success) throw new Error("Home resource unavailable");
            const value = transform(json);
            if (value === undefined) throw new Error("Home resource missing");
            return value;
          });
          if (isCurrent() && result !== undefined) setValue(result);
        } catch (error) {
          if (isCurrent()) console.error("Failed to load home resource", resource, error);
        } finally {
          if (isCurrent()) setBusy(false);
        }
      }
      await Promise.all([
        loadResource("recommendations", "/api/recommendations?section=all", setData, setLoading, json => json),
        loadResource("taste", "/api/taste-profile", setDetailedTaste, setTasteLoading, json => json.tasteProfile),
      ]);
    }

    const initialToken = validToken();
    setMounted(true);
    refresh();
    // The root UserProvider invalidates personalized caches on mutation, even
    // when HomeClient is unmounted. Wait until that event has finished.
    const handleUpdate = () => queueMicrotask(() => { if (active) refresh(); });
    const handleStorage = (event) => {
      if (event.key === "token" || event.key === null) refresh();
    };
    window.addEventListener("user-stats-update", handleUpdate);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("home-auth-change", refresh);
    if (initialToken) {      (async () => {
        try {
          const token = initialToken;
          const res = await fetch("/api/achievements", {
            headers: { Authorization: `Bearer ${token}` },
          });
          const data = await res.json().catch(() => null);
          if (active && getToken() === token && res.ok && data?.success && Array.isArray(data.notifications) && data.notifications.length > 0) {
            for (const key of data.notifications.slice(0, 3)) {
              const badge = (data.badges || []).find((b) => b.key === key);
              if (badge) {
                toast.success(`Achievement Earned: ${badge.title}`);
              }
            }
            await fetch("/api/achievements", {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ markNotified: data.notifications }),
            });
          }
        } catch {
          // silent
        }
      })();
    }
    return () => {
      active = false;
      requestVersion++;
      window.removeEventListener("user-stats-update", handleUpdate);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("home-auth-change", refresh);
    };
  }, []);
  const tabs = [
    { id: "recommendations", label: "For You", icon: Sparkles },
    { id: "moods", label: "Mood Discovery", icon: Wand2 },
    { id: "activity", label: "Friends Activity", icon: Users },
    { id: "taste", label: "Taste DNA", icon: Brain },
    { id: "similar-users", label: "Similar Users", icon: Heart },
  ];

  if (!mounted) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-[#0d1025] via-[#0a0b14] to-[#120a1a] text-white">
        <div className="h-[80vh] flex flex-col justify-center items-center text-center px-6 opacity-0">
          Loading...
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="min-h-screen bg-gradient-to-b from-[#0d1025] via-[#0a0b14] to-[#120a1a] text-white">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5 }}>
          <HeroCarousel />
          <div className="max-w-[1600px] w-full mx-auto px-6">
            <SearchBar />
            <NewReleases />
            <UpcomingMovies />
            <TrendingMovies />
          </div>
        </motion.div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#0d1025] via-[#0a0b14] to-[#120a1a] text-white">
      <HeroCarousel />

      <div className="relative border-b border-indigo-500/20 bg-gradient-to-r from-indigo-950/60 via-[#0b0d1a]/80 to-purple-950/50 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="w-full overflow-x-auto no-scrollbar">
            <div className="flex justify-start sm:justify-center gap-3 pb-1 min-w-max">
              {tabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-300 ${
                      activeTab === tab.id
                        ? "bg-gradient-to-r from-purple-600/20 to-cyan-600/20 border border-purple-500/40 text-white shadow-lg shadow-purple-500/10"
                        : "bg-zinc-900/40 border border-zinc-800/50 text-zinc-500 hover:text-white hover:bg-zinc-800/60 hover:border-zinc-700"
                    }`}
                  >
                    <Icon size={16} />
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-[1600px] w-full mx-auto px-6 pb-20">
        <AnimatePresence mode="wait">
          {activeTab === "moods" && (
            <motion.div
              key="moods"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="mt-8"
            >
              <MoodDiscoverySection />
            </motion.div>
          )}

          {activeTab === "recommendations" && (
            <motion.div
              key="recommendations"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="space-y-12 mt-8"
            >
              <SearchBar />
              <ContinueWatching />
              
              {loading ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Loader2 size={40} className="animate-spin text-purple-400 mb-4" />
                  <p className="text-zinc-500">Analyzing your taste profile...</p>
                </div>
              ) : (
                <>
                  <div>
                    <SectionHeader
                      icon={Sparkles}
                      title="Recommended For You"
                      subtitle="Curated picks based on your taste profile"
                      gradient="bg-gradient-to-br from-purple-500 to-fuchsia-500"
                    />
                    <MovieRow movies={data?.recommended} />
                  </div>

                  {data?.searchBasedRecommendations?.movies?.length > 0 && (
                    <div>
                      <SectionHeader
                        icon={Search}
                        title={`Because You Searched "${data.searchBasedRecommendations.query}"`}
                        subtitle="Recommendations based on your recent search query"
                        gradient="bg-gradient-to-br from-cyan-500 to-blue-500"
                      />
                      <MovieRow movies={data.searchBasedRecommendations.movies} />
                    </div>
                  )}

                  <NewReleases />
                  <UpcomingMovies />

                  {data?.becauseYouWatched?.map((section) => (
                    <div key={section.sourceMovie.id}>
                      <SectionHeader
                        icon={Eye}
                        title={`Because You Watched "${section.sourceMovie.title}"`}
                        subtitle="Movies similar to ones you've enjoyed"
                        gradient="bg-gradient-to-br from-orange-500 to-red-500"
                      />
                      <MovieRow movies={section.recommendations} />
                    </div>
                  ))}

                  {data?.curatedCollections?.map((collection) => (
                    <div key={collection.id}>
                      <SectionHeader
                        icon={Sparkles}
                        title={collection.title}
                        subtitle={collection.subtitle}
                        gradient={collection.gradient}
                      />
                      <MovieRow movies={collection.movies} />
                    </div>
                  ))}

                  <div>
                    <SectionHeader
                      icon={Gem}
                      title="Hidden Gems For Your Taste"
                      subtitle="Highly rated movies most people haven't discovered"
                      gradient="bg-gradient-to-br from-amber-500 to-yellow-500"
                    />
                    <MovieRow movies={data?.hiddenGems} />
                  </div>
                </>
              )}
            </motion.div>
          )}

          {activeTab === "activity" && (
            <motion.div
              key="activity"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="mt-8"
            >
              <SectionHeader
                icon={Users}
                title="Friends Activity"
                subtitle="See what your friends are watching and reviewing"
                gradient="bg-gradient-to-br from-green-500 to-emerald-500"
              />
              <FriendsActivityFeed />
            </motion.div>
          )}

          {activeTab === "taste" && (
            <motion.div
              key="taste"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="mt-8"
            >
              {tasteLoading && !detailedTaste && !data?.tasteProfile ? (
                <div className="flex flex-col items-center justify-center py-20">
                  <Loader2 size={40} className="animate-spin text-purple-400 mb-4" />
                  <p className="text-zinc-500">Loading your taste DNA...</p>
                </div>
              ) : (
                <TasteProfileCard
                  tasteProfile={detailedTaste || data?.tasteProfile}
                />
              )}
            </motion.div>
          )}

          {activeTab === "similar-users" && (
            <motion.div
              key="similar-users"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              transition={{ duration: 0.3 }}
              className="mt-8"
            >
              <SimilarUsersSection />
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mt-20 pt-10 border-t border-zinc-800/50 space-y-4">
          <TrendingMovies />
        </div>
      </div>
    </main>
  );
}
