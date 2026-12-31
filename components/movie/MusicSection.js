"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import { Play, Pause, Music, Disc3, ExternalLink } from "lucide-react";

function formatDuration(ms) {
  if (!ms) return "--:--";
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

export default function MusicSection({ soundtrackData }) {
  const [activeAlbumIndex, setActiveAlbumIndex] = useState(0);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const audioRef = useRef(null);

  if (!soundtrackData?.albums || soundtrackData.albums.length === 0) return null;

  const activeAlbum =
    soundtrackData.albums[activeAlbumIndex] || soundtrackData.albums[0];
  const tracks = activeAlbum.tracks || [];

  const handlePlayTrack = (index) => {
    const track = tracks[index];
    if (!track?.previewUrl) return;

    if (currentTrackIndex === index) {
      if (isPlaying) {
        audioRef.current?.pause();
        setIsPlaying(false);
      } else {
        audioRef.current?.play().catch(() => setIsPlaying(false));
        setIsPlaying(true);
      }
    } else {
      setCurrentTrackIndex(index);
      setIsPlaying(true);
      if (audioRef.current) {
        audioRef.current.src = track.previewUrl;
        audioRef.current.play().catch(() => setIsPlaying(false));
      }
    }
  };

  const handleEnded = () => {
    if (currentTrackIndex !== null && currentTrackIndex < tracks.length - 1) {
      handlePlayTrack(currentTrackIndex + 1);
    } else {
      setIsPlaying(false);
      setCurrentTrackIndex(null);
    }
  };

  return (
    <section
      id="soundtrack"
      className="max-w-6xl mx-auto px-6 md:px-10 pt-10 scroll-mt-20"
    >
      <audio
        ref={audioRef}
        onEnded={handleEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <h2 className="text-2xl font-bold flex items-center gap-2.5">
          <Music className="text-red-500" size={24} />
          Soundtrack &amp; Songs
        </h2>

        {soundtrackData.albums.length > 1 && (
          <div className="flex flex-wrap min-w-0 max-w-full gap-2 p-1 bg-zinc-900 rounded-xl border border-zinc-800 self-start sm:self-auto sm:max-w-[65%]">
            {soundtrackData.albums.map((album, idx) => (
              <button
                key={album.albumId || idx}
                type="button"
                aria-pressed={activeAlbumIndex === idx}
                onClick={() => {
                  setActiveAlbumIndex(idx);
                  setCurrentTrackIndex(null);
                  setIsPlaying(false);
                  if (audioRef.current) audioRef.current.src = "";
                }}
                className={`min-w-0 max-w-full whitespace-normal break-words text-left px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeAlbumIndex === idx
                    ? "bg-red-600 text-white shadow-md"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {album.title?.trim() || (album.albumType === "score" ? "Original Score" : "Soundtrack")}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Album Header Card */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 backdrop-blur-md p-6 flex flex-col md:flex-row gap-6 items-center md:items-start mb-6">
        <div className="relative w-36 h-36 sm:w-44 sm:h-44 shrink-0 rounded-xl overflow-hidden shadow-2xl border border-zinc-700/60 bg-zinc-800 flex items-center justify-center group">
          {activeAlbum.coverUrl ? (
            <Image
              src={activeAlbum.coverUrl}
              alt={activeAlbum.title}
              fill
              sizes="(max-width: 640px) 144px, 176px"
              className="object-cover group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <Disc3 size={48} className="text-zinc-600" />
          )}
        </div>

        <div className="flex-1 text-center md:text-left space-y-2">
          <div className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-red-500/10 text-red-400 border border-red-500/20">
            {activeAlbum.albumType === "score"
              ? "Original Score"
              : "Official Album"}
          </div>

          <h3 className="text-xl md:text-2xl font-bold text-white tracking-tight">
            {activeAlbum.title}
          </h3>

          {activeAlbum.composers?.length > 0 && (
            <p className="text-sm text-zinc-300">
              <span className="text-zinc-500">Composed by </span>
              <span className="font-semibold text-white">
                {activeAlbum.composers.map((c) => c.name).join(", ")}
              </span>
            </p>
          )}

          <div className="flex flex-wrap justify-center md:justify-start gap-4 text-xs text-zinc-400 pt-1">
            {activeAlbum.releaseDate && (
              <span>Released: {activeAlbum.releaseDate}</span>
            )}
            {activeAlbum.totalTracks > 0 && (
              <span>&bull; {activeAlbum.totalTracks} Tracks</span>
            )}
            {activeAlbum.recordLabel && (
              <span className="truncate max-w-xs">
                &bull; {activeAlbum.recordLabel}
              </span>
            )}
          </div>

          {/* Streaming Links */}
          <div className="flex flex-wrap justify-center md:justify-start gap-3 pt-3">
            {activeAlbum.streamingUrls?.appleMusic && (
              <a
                href={activeAlbum.streamingUrls.appleMusic}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-white border border-zinc-700 transition-all"
              >
                Apple Music <ExternalLink size={12} />
              </a>
            )}
            {activeAlbum.streamingUrls?.youtube && (
              <a
                href={activeAlbum.streamingUrls.youtube}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 text-red-300 border border-red-800/40 text-xs font-semibold transition-all"
              >
                YouTube <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>
      </div>

      {/* Track List */}
      {tracks.length > 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 overflow-hidden divide-y divide-zinc-800/60">
          {tracks.map((track, idx) => {
            const isThisPlaying = currentTrackIndex === idx && isPlaying;
            return (
              <div
                key={track.appleTrackId || idx}
                className={`flex items-center justify-between px-4 sm:px-6 py-3.5 transition-colors ${
                  isThisPlaying ? "bg-red-950/20" : "hover:bg-zinc-800/40"
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span className="text-zinc-500 font-mono text-xs w-5 text-right shrink-0">
                    {String(track.trackNumber).padStart(2, "0")}
                  </span>

                  {track.previewUrl ? (
                    <button
                      type="button"
                      onClick={() => handlePlayTrack(idx)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 ${
                        isThisPlaying
                          ? "bg-red-600 text-white"
                          : "bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                      }`}
                      aria-label={isThisPlaying ? "Pause" : "Play Preview"}
                    >
                      {isThisPlaying ? (
                        <Pause size={14} />
                      ) : (
                        <Play size={14} className="ml-0.5" />
                      )}
                    </button>
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-zinc-800/50 flex items-center justify-center shrink-0 text-zinc-600">
                      <Music size={14} />
                    </div>
                  )}

                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isThisPlaying ? "text-red-400" : "text-white"
                      }`}
                    >
                      {track.title}
                    </p>
                    <p className="text-xs text-zinc-400 truncate">
                      {track.artists?.join(", ") ||
                        activeAlbum.composers?.[0]?.name ||
                        "Original Motion Picture"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 ml-4">
                  {track.previewUrl && (
                    <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-800 text-zinc-400 border border-zinc-700/60">
                      30s Preview
                    </span>
                  )}
                  <span className="text-xs font-mono text-zinc-400">
                    {formatDuration(track.durationMs)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="p-6 rounded-2xl border border-zinc-800 bg-zinc-900/30 text-center text-zinc-400 text-sm">
          No tracklist details available for this soundtrack.
        </div>
      )}
    </section>
  );
}
