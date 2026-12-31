"use client";

import { useState, useEffect, useRef, useId, useCallback } from "react";
import Image from "next/image";
import { getImagePath } from "@/utils/imagePath";
import { X, Calendar, Star, ChevronDown, ChevronUp, Check, CheckCheck, Circle } from "lucide-react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { getPersonUrl } from "@/utils/slugify";
import { episodeOverviewPreview } from "@/lib/episode-overview.mjs";
import { parseResumeEpisodeHash } from "@/lib/continue-watching.mjs";
import { episodeRuntimeLabel } from "@/lib/episode-runtime.mjs";
import ExpandableSeriesDescription from "./ExpandableSeriesDescription";

function EpisodeOverview({ overview }) {
  const [expanded, setExpanded] = useState(false);
  const overviewId = useId();
  const { fullText, preview, truncated } = episodeOverviewPreview(overview);

  return (
    <div>
      <p id={overviewId} className="text-xs text-zinc-400 leading-relaxed whitespace-normal [overflow-wrap:anywhere]">
        {expanded ? fullText : preview}
      </p>
      {truncated && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={overviewId}
          onClick={() => setExpanded(value => !value)}
          className="mt-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300 cursor-pointer"
        >
          {expanded ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}

export default function SeasonsList({ seasons = [], seriesId }) {
  const [selectedSeasonNumber, setSelectedSeasonNumber] = useState(null);
  const [seasonDetails, setSeasonDetails] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const selectedHeaderRef = useRef(null);
  const seasonPanelId = useId();
  const [progress, setProgress] = useState(null);
  const [progressError, setProgressError] = useState(false);
  const [savingProgress, setSavingProgress] = useState(null);
  const [progressReload, setProgressReload] = useState(0);
  const savingRef = useRef(false);
  const requestRef = useRef(0);
  const resumeTargetRef = useRef(null);
  const episodesRef = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    async function loadProgress() {
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          setProgress({});
          setProgressError(false);
          return;
        }
        const res = await fetch(`/api/series-progress?seriesId=${seriesId}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.message);
        if (!controller.signal.aborted) {
          setProgress(data.progress);
          setProgressError(false);
        }
      } catch {
        if (!controller.signal.aborted) setProgressError(true);
      }
    }
    // Defer state changes until the effect has mounted.
    Promise.resolve().then(loadProgress);
    return () => controller.abort();
  }, [seriesId, progressReload]);

  async function saveProgress(action, episodeNumber) {
    if (savingRef.current) return;
    const token = localStorage.getItem("token");
    if (!token) { toast.error("Please log in to track episodes."); return; }
    const seasonNumber = selectedSeasonNumber;
    savingRef.current = true;
    setSavingProgress({ seasonNumber, episodeNumber, action });
    try {
      const res = await fetch("/api/series-progress", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ seriesId: Number(seriesId), seasonNumber, episodeNumber, action }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.message);
      setProgress(data.progress);
      setProgressError(false);
      // Continue Watching refreshes for every successful checkpoint, not just completion.
      window.dispatchEvent(new Event("user-stats-update"));
      toast.success(data.autoMarkedWatched ? "Series added to Watched!" :
        data.autoUnmarkedWatched ? "Series removed from Watched" :
        action === "previous_seasons" ? "Previous seasons marked watched" :
        action === "undo" ? "Episode progress updated" : `Watched through episode ${episodeNumber}`);
    } catch (err) {
      toast.error(err.message || "Could not save episode progress.");
    } finally {
      savingRef.current = false;
      setSavingProgress(null);
    }
  }


  // Keep the selected header in view when a previously open season collapses.
  useEffect(() => {
    if (selectedSeasonNumber !== null && selectedHeaderRef.current && !resumeTargetRef.current) {
      selectedHeaderRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [selectedSeasonNumber]);

  const openSeason = useCallback(async (seasonNumber) => {
    const requestId = ++requestRef.current;
    setSelectedSeasonNumber(seasonNumber);
    setLoading(true);
    setError(null);
    setSeasonDetails(null);

    try {
      const res = await fetch(`/api/movies/${seriesId}/season/${seasonNumber}`);
      if (!res.ok) {
        throw new Error(`HTTP error! status: ${res.status}`);
      }
      const data = await res.json();
      if (requestId !== requestRef.current) return;
      if (data && data.success !== false) {
        setSeasonDetails(data);
      } else {
        setError("Failed to load season details.");
      }
    } catch (err) {
      if (requestId !== requestRef.current) return;
      setError("An error occurred while loading episodes.");
      console.error(err);
    } finally { if (requestId === requestRef.current) setLoading(false); }
  }, [seriesId]);

  function handleSeasonClick(seasonNumber) {
    resumeTargetRef.current = null;
    if (selectedSeasonNumber === seasonNumber) {
      requestRef.current++;
      setLoading(false);
      setSelectedSeasonNumber(null);
      setSeasonDetails(null);
      return;
    }
    openSeason(seasonNumber);
  }

  // The hash does not make the server-rendered movie page dynamic. A resume
  // link opens only the requested season; normal visits remain collapsed.
  useEffect(() => {
    function resumeFromHash() {
      const target = parseResumeEpisodeHash(window.location.hash);
      if (!target) { resumeTargetRef.current = null; return; }
      document.getElementById("episodes")?.scrollIntoView({ block: "start", behavior: "auto" });
      if (!seasons.some(season => season.season_number === target.seasonNumber)) return;
      resumeTargetRef.current = target;
      openSeason(target.seasonNumber);
    }
    resumeFromHash();
    window.addEventListener("hashchange", resumeFromHash);
    return () => { window.removeEventListener("hashchange", resumeFromHash); requestRef.current++; };
  }, [seasons, openSeason]);

  useEffect(() => {
    const target = resumeTargetRef.current;
    if (!target || !seasonDetails || selectedSeasonNumber !== target.seasonNumber) return;
    const frame = requestAnimationFrame(() => {
      const episode = document.getElementById(`episodes-s${target.seasonNumber}-e${target.episodeNumber}`);
      (episode || episodesRef.current)?.scrollIntoView({ block: "start", behavior: "auto" });
      resumeTargetRef.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [seasonDetails, selectedSeasonNumber]);

  const activeSeason = seasons.find((s) => s.season_number === selectedSeasonNumber);
  const progressUnavailable = progress === null || progressError;
  const previousSeasonsComplete = seasons
    .filter(s => s.season_number > 0 && s.season_number < selectedSeasonNumber && s.episode_count > 0)
    .every(s => (progress?.[s.season_number] || 0) >= s.episode_count);
  const savingPreviousSeasons = savingProgress?.seasonNumber === selectedSeasonNumber &&
    savingProgress?.action === "previous_seasons";

  const getCombinedCast = () => {
    if (!seasonDetails) return [];
    const castList = [...(seasonDetails.credits?.cast || [])];
    const seen = new Set(castList.map((c) => c.id));

    if (seasonDetails.episodes) {
      for (const ep of seasonDetails.episodes) {
        if (ep.guest_stars) {
          for (const gs of ep.guest_stars) {
            if (!seen.has(gs.id)) {
              seen.add(gs.id);
              castList.push(gs);
            }
          }
        }
      }
    }
    return castList;
  };

  return (
    <div className="space-y-8">
      {/* Seasons Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {seasons
          .filter((s) => s.season_number > 0)
          .map((season) => {
            const isSelected = selectedSeasonNumber === season.season_number;
            return (
              <div key={season.id} className={`min-w-0 ${isSelected ? "col-span-full space-y-3" : "h-full"}`}>
                <div className={`rounded-xl border transition-all duration-300 group ${
                  isSelected
                    ? "border-cyan-500 bg-cyan-950/20 shadow-lg shadow-cyan-500/10"
                    : "h-full border-zinc-850 bg-zinc-900/30 hover:border-zinc-700 hover:bg-zinc-900/50 hover:scale-[1.02]"
                }`}>
                  <button
                  ref={isSelected ? selectedHeaderRef : null}
                  id={`${seasonPanelId}-heading-${season.season_number}`}
                  type="button"
                  aria-expanded={isSelected}
                  aria-controls={isSelected ? `${seasonPanelId}-panel-${season.season_number}` : undefined}
                  onClick={() => handleSeasonClick(season.season_number)}
                  className="flex w-full gap-4 rounded-xl p-4 text-left cursor-pointer"
                  >
                  <div className="relative w-20 h-28 shrink-0 rounded-lg overflow-hidden border border-zinc-800 bg-zinc-950">
                    {season.poster_path ? (
                      <Image
                        src={`https://image.tmdb.org/t/p/w185${season.poster_path}`}
                        alt={season.name}
                        fill
                        sizes="80px"
                        className="object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="absolute inset-0 flex items-center justify-center text-zinc-700 bg-zinc-900 text-[10px] font-bold">
                        No Poster
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-center">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-base text-white truncate group-hover:text-cyan-400 transition-colors">
                        {season.name}
                      </h3>
                      {isSelected ? (
                        <ChevronUp size={16} className="text-cyan-400 shrink-0" />
                      ) : (
                        <ChevronDown size={16} className="text-zinc-500 shrink-0 group-hover:text-zinc-300" />
                      )}
                    </div>
                    <p className="text-xs text-amber-500 font-semibold mt-1">
                      {season.episode_count} Episodes
                      {progress !== null && !progressError && (
                        <span className="ml-2 text-emerald-400">
                          · {Math.min(progress[season.season_number] || 0, season.episode_count)} watched
                        </span>
                      )}
                    </p>
                    {season.air_date && (
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Aired: {new Date(season.air_date).toLocaleDateString("en-US", { year: "numeric", month: "short" })}
                      </p>
                    )}
                  </div>
                  </button>
                  {!isSelected && season.overview && (
                    <ExpandableSeriesDescription
                      overview={season.overview}
                      limit={150}
                      className="px-4 pb-4 text-left"
                      textClassName="text-xs text-zinc-400"
                    />
                  )}
                </div>
                {/* Details stay inside the selected season, directly below its header. */}
                {isSelected && (
                  <div
                    id={`${seasonPanelId}-panel-${season.season_number}`}
                    role="region"
                    aria-labelledby={`${seasonPanelId}-heading-${season.season_number}`}
                    className="min-w-0 rounded-2xl border border-zinc-850 bg-zinc-950/70 p-3 sm:p-6 md:p-8 space-y-6 md:space-y-8 shadow-2xl relative scroll-mt-24"
                  >
                    {/* Header */}
                    <div className="flex justify-between items-start gap-4">
                      <div className="flex gap-4 md:gap-6 items-center md:items-start flex-col md:flex-row">
                        {activeSeason?.poster_path && (
                          <div className="relative w-24 h-36 shrink-0 rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900 shadow-lg hidden md:block">
                            <Image
                              src={`https://image.tmdb.org/t/p/w185${activeSeason.poster_path}`}
                              alt={activeSeason.name}
                              fill
                              sizes="96px"
                              className="object-cover"
                            />
                          </div>
                        )}
                        <div className="space-y-2 text-center md:text-left">
                          <h3 className="text-2xl font-bold text-white flex items-center justify-center md:justify-start gap-3">
                            {activeSeason?.name || `Season ${selectedSeasonNumber}`}
                          </h3>
                          <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 text-xs font-semibold uppercase tracking-wider text-zinc-400">
                            <span className="text-amber-500">{activeSeason?.episode_count} Episodes</span>
                            {activeSeason?.air_date && (
                              <span className="flex items-center gap-1">
                                <Calendar size={12} />
                                Aired {new Date(activeSeason.air_date).toLocaleDateString("en-US", { year: "numeric", month: "long" })}
                              </span>
                            )}
                          </div>
                          {(seasonDetails?.overview || activeSeason?.overview) && (
                            <ExpandableSeriesDescription
                              overview={seasonDetails?.overview || activeSeason?.overview}
                              className="max-w-3xl mt-2"
                              textClassName="text-sm text-zinc-400"
                            />
                          )}
                        </div>
                      </div>

                      <button
                        onClick={() => {
                          resumeTargetRef.current = null;
                          requestRef.current++;
                          setLoading(false);
                          setSelectedSeasonNumber(null);
                          setSeasonDetails(null);
                        }}
                        className="p-2 hover:bg-zinc-900 rounded-full border border-zinc-800 hover:border-zinc-700 transition-all text-zinc-400 hover:text-white cursor-pointer"
                      >
                        <X size={18} />
                      </button>
                    </div>

                    {/* Error State */}
                    {error && (
                      <div className="text-center py-8 text-sm text-red-400 font-medium bg-red-950/10 border border-red-900/30 rounded-xl">
                        {error}
                      </div>
                    )}

                    {/* Loading State */}
                    {loading && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {[1, 2, 3, 4].map((i) => (
                          <div key={i} className="flex gap-4 p-4 rounded-xl border border-zinc-900 bg-zinc-900/20 animate-pulse">
                            <div className="w-28 aspect-video shrink-0 bg-zinc-900 rounded-lg animate-pulse" />
                            <div className="flex-1 space-y-2">
                              <div className="h-4 bg-zinc-900 rounded w-3/4 animate-pulse" />
                              <div className="h-3 bg-zinc-900 rounded w-1/4 animate-pulse" />
                              <div className="h-3 bg-zinc-900 rounded w-5/6 animate-pulse" />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Season Cast */}
                    {seasonDetails && getCombinedCast().length > 0 && (
                      <div className="space-y-4">
                        <h4 className="text-lg font-bold text-zinc-300 uppercase tracking-widest text-xs border-b border-zinc-900/60 pb-3">
                          Season Cast & Contestants
                        </h4>
                        <div className="flex gap-4 overflow-x-auto pb-4 scrollbar-thin scrollbar-thumb-zinc-800 scrollbar-track-transparent">
                          {getCombinedCast().slice(0, 50).map((p) => (
                            <Link
                              key={p.credit_id || p.id}
                              href={getPersonUrl(p.id, p.name)}
                              className="w-28 shrink-0 rounded-xl border border-zinc-900 bg-zinc-900/20 overflow-hidden hover:border-cyan-500/50 transition-all group flex flex-col"
                            >
                              <div className="relative w-full aspect-[3/4] bg-zinc-900">
                                {p.profile_path ? (
                                  <Image
                                    src={getImagePath(p.profile_path)}
                                    alt={p.name}
                                    fill
                                    sizes="112px"
                                    className="object-cover group-hover:scale-105 transition-transform duration-500"
                                  />
                                ) : (
                                  <div className="absolute inset-0 flex items-center justify-center text-zinc-700 text-xs">
                                    No Image
                                  </div>
                                )}
                              </div>
                              <div className="p-2 flex-1 min-w-0 flex flex-col justify-center bg-zinc-950/40">
                                <p className="font-semibold text-xs text-white truncate group-hover:text-cyan-400 transition-colors">
                                  {p.name}
                                </p>
                                <p className="text-[10px] text-zinc-500 truncate mt-0.5">
                                  {p.character}
                                </p>
                              </div>
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Episodes List */}
                    {seasonDetails && seasonDetails.episodes && (
                      <div ref={episodesRef} className="space-y-6 scroll-mt-24">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-900 pb-3">
                          <div>
                            <h4 className="text-xs font-bold text-zinc-300 uppercase tracking-widest">Episodes</h4>
                            {progress !== null && !progressError && (
                              <p className="mt-1 text-xs font-medium text-emerald-400">
                                {seasonDetails.episodes.filter(ep => ep.episode_number <= (progress[selectedSeasonNumber] || 0)).length} / {seasonDetails.episodes.length} watched
                              </p>
                            )}
                          </div>
                          {selectedSeasonNumber > 1 && (
                            <button type="button" onClick={() => saveProgress("previous_seasons")}
                              disabled={Boolean(savingProgress) || progressUnavailable || previousSeasonsComplete}
                              aria-busy={savingPreviousSeasons}
                              className={`rounded-lg border border-emerald-700/60 bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-900/50 disabled:cursor-not-allowed ${savingPreviousSeasons ? "animate-pulse opacity-50" : ""} ${progressUnavailable || previousSeasonsComplete ? "opacity-50" : ""}`}>
                              <span className="inline-flex items-center gap-1.5"><CheckCheck size={15} /> {savingPreviousSeasons ? "Saving..." : "Mark previous seasons watched"}</span>
                            </button>
                          )}
                        </div>
                        {progressError && <div className="text-xs text-amber-400">Could not load your progress. <button type="button" className="underline" onClick={() => setProgressReload(n => n + 1)}>Retry</button></div>}
                        {progress === null && !progressError && <p className="text-xs text-zinc-500">Loading episode progress…</p>}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                          {seasonDetails.episodes.map((episode) => {
                            const watched = episode.episode_number <= (progress?.[selectedSeasonNumber] || 0);
                            const runtimeLabel = episodeRuntimeLabel(episode.runtime);
                            const isSavingEpisode = savingProgress?.seasonNumber === selectedSeasonNumber &&
                              savingProgress?.episodeNumber === episode.episode_number;
                            return (
                              <div
                                key={episode.id}
                                id={`episodes-s${selectedSeasonNumber}-e${episode.episode_number}`}
                                className="scroll-mt-24 flex items-start gap-4 p-4 rounded-xl border border-zinc-900 bg-zinc-900/20 hover:border-zinc-805 hover:bg-zinc-900/40 transition-colors"
                              >
                                <div className="flex w-28 shrink-0 flex-col items-start">
                                  <span className="relative z-10 ml-1 -mb-px rounded-t-md border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[10px] font-bold tracking-wide text-cyan-300 shadow-sm">
                                    EP {episode.episode_number}
                                  </span>
                                  <div className="relative w-full aspect-video rounded-lg overflow-hidden border border-zinc-850 bg-zinc-950">
                                    {episode.still_path ? (
                                      <Image
                                        src={getImagePath(episode.still_path)}
                                        alt={episode.name}
                                        fill
                                        sizes="112px"
                                        className="object-cover"
                                      />
                                    ) : (
                                      <div className="absolute inset-0 flex items-center justify-center text-zinc-700 bg-zinc-900 text-[10px] font-bold">
                                        No Image
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex flex-col items-start justify-between gap-1 sm:flex-row sm:gap-2">
                                    <h5 className="min-w-0 max-w-full flex-1 font-semibold text-sm text-white whitespace-normal [overflow-wrap:anywhere]">
                                      {episode.name}
                                    </h5>
                                    {episode.vote_average > 0 && (
                                      <span className="flex items-center gap-0.5 text-amber-500 text-xs font-bold shrink-0">
                                        <Star size={10} fill="currentColor" /> {episode.vote_average.toFixed(1)}
                                      </span>
                                    )}
                                  </div>
                                  {(episode.air_date || runtimeLabel) && (
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-zinc-500">
                                      {episode.air_date && <span>Aired: {new Date(episode.air_date).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })}</span>}
                                      {runtimeLabel && <span className="whitespace-nowrap"><span className="sr-only">Duration: </span>{runtimeLabel}</span>}
                                    </div>
                                  )}
                                  {episode.overview ? (
                                    <EpisodeOverview overview={episode.overview} />
                                  ) : (
                                    <p className="text-xs text-zinc-600 italic">
                                      No description available.
                                    </p>
                                  )}
                                  <div className="pt-2">
                                    <button type="button"
                                      disabled={Boolean(savingProgress) || progressUnavailable}
                                      aria-busy={isSavingEpisode}
                                      onClick={() => saveProgress(watched ? "undo" : "mark", episode.episode_number)}
                                      aria-label={watched ? `Unwatch from episode ${episode.episode_number} onward` : `Mark watched through episode ${episode.episode_number}`}
                                      title={watched ? "Unwatch this and later episodes in this season" : "Mark this and all earlier episodes in this season watched"}
                                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold active:scale-95 disabled:cursor-not-allowed ${isSavingEpisode ? "animate-pulse opacity-50" : ""} ${progressUnavailable ? "opacity-50" : ""} ${watched ? "border-emerald-600/50 bg-emerald-950/50 text-emerald-300 hover:bg-emerald-900/60" : "border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-emerald-500/50 hover:text-emerald-300"}`}>
                                      {isSavingEpisode ? "Saving..." : watched ? <><Check size={13} /> Watched <span className="text-emerald-400/70">· Undo</span></> : <><Circle size={13} /> Mark watched</>}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
      </div>
    </div>
  );
}
