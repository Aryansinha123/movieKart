# MovieKart — Music Albums & Songs Integration Guide (`music.md`)

This document is the complete architectural blueprint and implementation specification for integrating **Music Soundtracks, Original Scores, and Song Lists** into MovieKart's Movie Information pages (`/movie/[id]`).

---

## Table of Contents

1. [Executive Summary & Motivation](#1-executive-summary--motivation)
2. [Feature Scope & User Experience](#2-feature-scope--user-experience)
3. [Data Sourcing Architecture](#3-data-sourcing-architecture)
4. [Database Models (Mongoose/MongoDB)](#4-database-models-mongoosemongodb)
5. [Backend & Data Pipeline (`lib/music.js`)](#5-backend--data-pipeline-libmusicjs)
6. [API Route Specifications](#6-api-route-specifications)
7. [Frontend UI Components Design](#7-frontend-ui-components-design)
8. [Page Integration (`app/movie/[id]/page.js`)](#8-page-integration-appmovieidpagejs)
9. [SEO & Structured Data (`MusicAlbum` / `MusicRecording`)](#9-seo--structured-data-musicalbum--musicrecording)
10. [Edge Cases & Error Handling](#10-edge-cases--error-handling)
11. [Step-by-Step Implementation Plan](#11-step-by-step-implementation-plan)
12. [Environment Variables & Verification](#12-environment-variables--verification)

---

## 1. Executive Summary & Motivation

MovieKart currently delivers comprehensive movie data including cast, crew, trailers, OTT streaming platforms, reviews, and personalized recommendations. However, **music and original soundtracks (OST)** represent one of the most culturally significant aspects of cinema—especially for Hollywood blockbusters, regional Indian cinema (Bollywood, Tollywood, Kollywood), and animated features.

### Key Benefits:
- **Enhanced User Engagement**: Users can browse soundtrack albums, discover featured songs, see track durations, listen to 30-second audio previews directly on MovieKart, and jump to Spotify, Apple Music, or YouTube Music.
- **Composer Recognition**: Directly honors legendary composers (e.g., Hans Zimmer, A.R. Rahman, John Williams, Ludwig Göransson) by pulling their official credits from TMDB.
- **Search Engine Optimization (SEO)**: Soundtracks generate massive search volume (`"[Movie Title] songs list"`, `"[Movie Title] OST download"`, `"[Movie Title] composer"`). By incorporating Schema.org `MusicAlbum` and `MusicRecording` microdata, MovieKart captures rich snippet traffic.

---

## 2. Feature Scope & User Experience

```
+-----------------------------------------------------------------------------------+
|  [MOVIE HERO / POSTER / DETAILS / WHERE TO WATCH / BUTTONS]                       |
+-----------------------------------------------------------------------------------+
|  [TRAILERS & VIDEOS]                                                              |
+-----------------------------------------------------------------------------------+
|  [CAST & DIRECTORS]                                                               |
+-----------------------------------------------------------------------------------+
|  🎵 SOUNDTRACK & SONGS (New MusicSection)                                         |
|  +-----------------------------------------------------------------------------+  |
|  | [Album Cover]  Dune: Part Two (Original Motion Picture Soundtrack)         |  |
|  |                Composed by Hans Zimmer • 2024 • 25 Tracks • WaterTower Music|  |
|  |                [Play Album Preview] [Spotify Badge] [Apple Music] [YouTube] |  |
|  +-----------------------------------------------------------------------------+  |
|  | [Tabs: Original Score (25) | Featured Songs (4)]                            |  |
|  +-----------------------------------------------------------------------------+  |
|  |  #  Title                        Artists              Duration    Preview   |  |
|  | 01. Beginnings                   Hans Zimmer            4:25      ▶ [||||]  |  |
|  | 02. Worm Ride                    Hans Zimmer            2:19      ▶ [||||]  |  |
|  | 03. Kiss the Ring                Hans Zimmer            3:12      ▶ [||||]  |  |
|  +-----------------------------------------------------------------------------+  |
+-----------------------------------------------------------------------------------+
|  [GALLERY / BACKDROPS]                                                            |
+-----------------------------------------------------------------------------------+
|  [RECOMMENDATIONS & REVIEWS]                                                      |
+-----------------------------------------------------------------------------------+
```

### Highlights:
1. **Interactive Album Card**: Vinyl/sleeve artwork, release year, record label, total runtime, and composer attribution.
2. **Tabbed Navigation**: Switch between **Original Score** (instrumental compositions) and **Soundtrack / Singles** (vocal/featured tracks) when applicable.
3. **In-Browser Audio Player**: Non-intrusive 30-second audio preview playback with animated equalizer waves, play/pause controls, and volume control.
4. **Streaming Direct Links**: Quick launch badges for Spotify, Apple Music, YouTube Music, and Amazon Music.
5. **Mobile-Responsive & Dark Mode**: Engineered to match MovieKart's Tailwind v4 dark theme (`bg-black`, `bg-zinc-900`, `border-zinc-800`).

---

## 3. Data Sourcing Architecture

To ensure high reliability, zero upfront API cost, and instant setup, MovieKart uses a **Multi-Tier Hybrid Strategy**:

```mermaid
flowchart TD
    A[Movie Page Request /movie/slug-id] --> B{Cache in MongoDB?}
    B -- Yes (Valid < 14 Days) --> C[Return Cached Soundtrack Data]
    B -- No / Stale --> D[Fetch TMDB Credits for Composer]
    D --> E[Query iTunes Search API (Zero API Key Required)]
    E -- Found Album & Tracks --> F[Format Data with 30s Audio Previews]
    E -- Missing / Incomplete --> G{Spotify Credentials Available?}
    G -- Yes --> H[Query Spotify Web API Search]
    G -- No --> I[Fallback to TMDB Crew 'Soundtrack/Music' Only]
    F --> J[Save to MongoDB MovieSoundtrack Collection]
    H --> J
    J --> K[Render MusicSection on Page]
```

### Tier 1: Zero-Key Automatic Provider (iTunes / Apple Music Search API)
- **URL**: `https://itunes.apple.com/search?term={movieTitle}+soundtrack&entity=album&limit=5`
- **Tracklist Endpoint**: `https://itunes.apple.com/lookup?id={collectionId}&entity=song`
- **Advantages**:
  - No API key or credit card required.
  - High rate limits (over 20 calls/min per IP).
  - Supplies 30-second AAC audio preview URLs (`previewUrl`).
  - High-resolution album artwork (scalable up to 1000x1000).
  - Explicit track flags, track lengths, artist links, and Apple Music store links.

### Tier 2: Spotify Web API (Optional Enhancement)
- Used when `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET` are present in `.env.local`.
- Enables embedded Spotify widgets (`https://open.spotify.com/embed/album/{id}`).
- Client Credentials flow: token cached in memory for 1 hour.

### Tier 3: TMDB Music Credits Enrichment
- Inspects TMDB's `/movie/{id}/credits` crew:
  - Jobs: `Original Music Composer`, `Music`, `Songs`, `Music Supervisor`.
  - Ensures accurate matching and credits even when album search titles vary slightly.

### Tier 4: MongoDB Persistent Cache
- Fetched results are cached in the `MovieSoundtrack` collection with a 14-day TTL.
- Eliminates repeated external network calls and guarantees fast SSR response times.

---

## 4. Database Models (Mongoose/MongoDB)

Create a dedicated model in `models/MovieSoundtrack.js`:

```javascript
// models/MovieSoundtrack.js
import mongoose from "mongoose";

const TrackSchema = new mongoose.Schema(
  {
    trackNumber: { type: Number, required: true },
    title: { type: String, required: true, trim: true },
    artists: [{ type: String, trim: true }],
    durationMs: { type: Number, default: 0 },
    previewUrl: { type: String, default: null }, // 30-second audio stream URL
    spotifyTrackId: { type: String, default: null },
    appleTrackId: { type: String, default: null },
    explicit: { type: Boolean, default: false },
    isrc: { type: String, default: null },
  },
  { _id: false }
);

const AlbumSchema = new mongoose.Schema(
  {
    albumId: { type: String, required: true },
    title: { type: String, required: true, trim: true },
    albumType: {
      type: String,
      enum: ["score", "soundtrack", "compilation", "single", "unknown"],
      default: "soundtrack",
    },
    coverUrl: { type: String, default: null },
    releaseDate: { type: String, default: null },
    recordLabel: { type: String, default: null },
    totalTracks: { type: Number, default: 0 },
    composers: [
      {
        name: { type: String, required: true },
        tmdbPersonId: { type: Number, default: null },
      },
    ],
    streamingUrls: {
      spotify: { type: String, default: null },
      appleMusic: { type: String, default: null },
      youtube: { type: String, default: null },
      amazonMusic: { type: String, default: null },
    },
    tracks: [TrackSchema],
  },
  { _id: false }
);

const MovieSoundtrackSchema = new mongoose.Schema(
  {
    movieId: { type: Number, required: true, unique: true, index: true },
    movieTitle: { type: String, required: true },
    mediaType: { type: String, enum: ["movie", "tv"], default: "movie" },
    releaseYear: { type: String, default: null },
    source: {
      type: String,
      enum: ["itunes", "spotify", "manual", "tmdb-credits"],
      default: "itunes",
    },
    albums: [AlbumSchema],
    isManuallyCurated: { type: Boolean, default: false },
    lastFetchedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
  }
);

// TTL index or automatic expiration check
MovieSoundtrackSchema.index({ lastFetchedAt: 1 });

export default mongoose.models.MovieSoundtrack ||
  mongoose.model("MovieSoundtrack", MovieSoundtrackSchema);
```

---

## 5. Backend & Data Pipeline (`lib/music.js`)

Create `lib/music.js` to manage fetching, validation, caching, and parsing:

```javascript
// lib/music.js
import connectDB from "@/lib/mongodb";
import MovieSoundtrack from "@/models/MovieSoundtrack";

const CACHE_TTL_DAYS = 14;

/**
 * Extracts music crew (composers, music directors) from TMDB credits
 */
export function extractMusicCrew(credits) {
  if (!credits?.crew) return [];
  const musicJobs = ["Original Music Composer", "Music", "Music Director", "Songs"];
  return credits.crew
    .filter((member) => musicJobs.includes(member.job))
    .map((member) => ({
      name: member.name,
      tmdbPersonId: member.id,
      job: member.job,
    }));
}

/**
 * Clean title for higher search accuracy (removes parentheses, colons, sequels where appropriate)
 */
function sanitizeSearchQuery(title) {
  return title
    .replace(/[^\w\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Fetches soundtrack albums and tracks from iTunes Search API
 */
export async function fetchFromITunes(movieTitle, releaseYear, composers = []) {
  try {
    const cleanTitle = sanitizeSearchQuery(movieTitle);
    const composerName = composers[0]?.name ? ` ${composers[0].name}` : "";
    const searchTerm = encodeURIComponent(`${cleanTitle} soundtrack${composerName}`);

    const searchRes = await fetch(
      `https://itunes.apple.com/search?term=${searchTerm}&entity=album&limit=6`,
      { next: { revalidate: 86400 } }
    );
    if (!searchRes.ok) return null;

    const searchData = await searchRes.json();
    if (!searchData.results || searchData.results.length === 0) {
      // Fallback: search title + OST
      const fallbackTerm = encodeURIComponent(`${cleanTitle} OST`);
      const fallbackRes = await fetch(
        `https://itunes.apple.com/search?term=${fallbackTerm}&entity=album&limit=3`
      );
      if (!fallbackRes.ok) return null;
      const fallbackData = await fallbackRes.json();
      if (!fallbackData.results?.length) return null;
      searchData.results = fallbackData.results;
    }

    const candidateAlbums = searchData.results;

    // Pick top matching albums (Score / Soundtrack)
    const albums = [];

    for (const albumItem of candidateAlbums.slice(0, 2)) {
      const collectionId = albumItem.collectionId;
      if (!collectionId) continue;

      // Lookup tracks for collection
      const lookupRes = await fetch(
        `https://itunes.apple.com/lookup?id=${collectionId}&entity=song&limit=100`
      );
      if (!lookupRes.ok) continue;
      const lookupData = await lookupRes.json();

      const trackItems = lookupData.results?.filter((r) => r.wrapperType === "track") || [];
      if (trackItems.length === 0) continue;

      // Upgrade artwork resolution to 600x600
      const highResArtwork = albumItem.artworkUrl100
        ? albumItem.artworkUrl100.replace("100x100bb.jpg", "600x600bb.jpg")
        : null;

      const albumType = albumItem.collectionName.toLowerCase().includes("score")
        ? "score"
        : "soundtrack";

      albums.push({
        albumId: String(collectionId),
        title: albumItem.collectionName,
        albumType,
        coverUrl: highResArtwork,
        releaseDate: albumItem.releaseDate ? albumItem.releaseDate.substring(0, 10) : null,
        recordLabel: albumItem.copyright || null,
        totalTracks: trackItems.length,
        composers: composers.map((c) => ({ name: c.name, tmdbPersonId: c.tmdbPersonId })),
        streamingUrls: {
          appleMusic: albumItem.collectionViewUrl,
          spotify: null,
          youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(
            albumItem.collectionName + " full album"
          )}`,
          amazonMusic: null,
        },
        tracks: trackItems.map((track) => ({
          trackNumber: track.trackNumber || 1,
          title: track.trackName,
          artists: [track.artistName].filter(Boolean),
          durationMs: track.trackTimeMillis || 0,
          previewUrl: track.previewUrl || null,
          appleTrackId: String(track.trackId),
          explicit: track.trackExplicitness === "explicit",
        })),
      });
    }

    return albums;
  } catch (error) {
    console.error("iTunes soundtrack fetch failed:", error);
    return null;
  }
}

/**
 * Get or fetch Movie Soundtrack with MongoDB caching
 */
export async function getMovieSoundtrackData({ movieId, movieTitle, releaseDate, credits }) {
  if (!movieId || !movieTitle) return null;

  try {
    await connectDB();

    // 1. Check existing MongoDB cache
    const existing = await MovieSoundtrack.findOne({ movieId }).lean();
    if (existing) {
      const isFresh =
        existing.isManuallyCurated ||
        Date.now() - new Date(existing.lastFetchedAt).getTime() <
          CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;

      if (isFresh && existing.albums?.length > 0) {
        return existing;
      }
    }

    // 2. Extract composer crew
    const composers = extractMusicCrew(credits);
    const releaseYear = releaseDate ? releaseDate.substring(0, 4) : null;

    // 3. Query iTunes API
    const albums = await fetchFromITunes(movieTitle, releaseYear, composers);

    if (!albums || albums.length === 0) {
      // If no full album was found, fallback to composers only
      if (composers.length > 0) {
        const minimalData = {
          movieId,
          movieTitle,
          releaseYear,
          source: "tmdb-credits",
          albums: [
            {
              albumId: `credits-${movieId}`,
              title: `${movieTitle} (Original Soundtrack)`,
              albumType: "score",
              coverUrl: null,
              releaseDate: releaseYear,
              totalTracks: 0,
              composers,
              streamingUrls: {
                youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(
                  movieTitle + " OST soundtrack"
                )}`,
              },
              tracks: [],
            },
          ],
          lastFetchedAt: new Date(),
        };

        await MovieSoundtrack.findOneAndUpdate({ movieId }, minimalData, {
          upsert: true,
          new: true,
        });
        return minimalData;
      }
      return null;
    }

    // 4. Save to MongoDB
    const soundtrackDoc = {
      movieId,
      movieTitle,
      releaseYear,
      source: "itunes",
      albums,
      lastFetchedAt: new Date(),
    };

    const saved = await MovieSoundtrack.findOneAndUpdate(
      { movieId },
      soundtrackDoc,
      { upsert: true, new: true }
    ).lean();

    return saved;
  } catch (error) {
    console.error(`Error in getMovieSoundtrackData for movie ${movieId}:`, error);
    return null;
  }
}
```

---

## 6. API Route Specifications

### 1. `GET /api/movies/[id]/music`
Fetches soundtrack and song details for a specific movie or series.

- **Route File**: `app/api/movies/[id]/music/route.js`
- **Method**: `GET`
- **Parameters**: `id` (TMDB numeric ID or slug)
- **Response Format**:
```json
{
  "success": true,
  "movieId": 693134,
  "movieTitle": "Dune: Part Two",
  "albums": [
    {
      "albumId": "1732958223",
      "title": "Dune: Part Two (Original Motion Picture Soundtrack)",
      "albumType": "score",
      "coverUrl": "https://is1-ssl.mzstatic.com/image/thumb/Music.../600x600bb.jpg",
      "releaseDate": "2024-02-23",
      "totalTracks": 25,
      "composers": [{ "name": "Hans Zimmer", "tmdbPersonId": 947 }],
      "streamingUrls": {
        "appleMusic": "https://music.apple.com/...",
        "youtube": "https://www.youtube.com/results?search_query=Dune+Part+Two+OST"
      },
      "tracks": [
        {
          "trackNumber": 1,
          "title": "Beginnings",
          "artists": ["Hans Zimmer"],
          "durationMs": 265000,
          "previewUrl": "https://audio-ssl.itunes.apple.com/itunes-assets/...m4a",
          "explicit": false
        }
      ]
    }
  ]
}
```

### 2. `POST /api/movies/[id]/music` (Curator / Admin Override)
Allows administrators to manually adjust track titles, add Spotify album links, or curate regional albums where automated search results require adjustments.

- **Payload**:
```json
{
  "albumTitle": "Kalki 2898 AD (Original Motion Picture Soundtrack)",
  "composers": [{ "name": "Santhosh Narayanan" }],
  "spotifyUrl": "https://open.spotify.com/album/...",
  "tracks": [...]
}
```

---

## 7. Frontend UI Components Design

All components should be located in `components/movie/`:

### 1. `components/movie/MusicSection.js` (Main Container)
- Handles album tabs (if both Score and Songs exist).
- Shows album cover art, title, release year, composers, and streaming badges.
- Displays the responsive track table.
- Holds active track state for audio playback.

### 2. `components/movie/TrackItem.js` (Individual Row)
- Renders:
  - Track number / Animated audio bars when currently playing.
  - Play / Pause button (`lucide-react` `Play` & `Pause` icons).
  - Title and Artist names.
  - Duration formatted as `m:ss`.
  - Preview badge ("30s Preview").

### 3. `components/movie/AudioPreviewPlayer.js` (Inline / Floating Audio Controller)
- Implements HTML5 `<audio>` element with custom control aesthetics.
- Features:
  - Progress slider (`<input type="range">`) with elapsed and remaining time.
  - Auto-pauses when another track is selected.
  - Smooth volume control and mute toggle.

#### Sample Code: `components/movie/MusicSection.js`
```jsx
// components/movie/MusicSection.js
"use client";

import { useState, useRef } from "react";
import Image from "next/image";
import { Play, Pause, Music, Disc3, ExternalLink, Volume2, VolumeX } from "lucide-react";

function formatDuration(ms) {
  if (!ms) return "--:--";
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? "0" : ""}${seconds}`;
}

export default function MusicSection({ soundtrackData }) {
  if (!soundtrackData?.albums || soundtrackData.albums.length === 0) return null;

  const [activeAlbumIndex, setActiveAlbumIndex] = useState(0);
  const [currentTrackIndex, setCurrentTrackIndex] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const audioRef = useRef(null);

  const activeAlbum = soundtrackData.albums[activeAlbumIndex] || soundtrackData.albums[0];
  const tracks = activeAlbum.tracks || [];

  const handlePlayTrack = (index) => {
    const track = tracks[index];
    if (!track?.previewUrl) return;

    if (currentTrackIndex === index) {
      if (isPlaying) {
        audioRef.current?.pause();
        setIsPlaying(false);
      } else {
        audioRef.current?.play();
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
      // Auto-play next track preview if available
      handlePlayTrack(currentTrackIndex + 1);
    } else {
      setIsPlaying(false);
      setCurrentTrackIndex(null);
    }
  };

  return (
    <section id="soundtrack" className="max-w-6xl mx-auto px-6 md:px-10 pt-10 scroll-mt-20">
      <audio
        ref={audioRef}
        onEnded={handleEnded}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <h2 className="text-2xl font-bold flex items-center gap-2.5">
          <Music className="text-red-500" size={24} />
          Soundtrack & Songs
        </h2>

        {soundtrackData.albums.length > 1 && (
          <div className="flex gap-2 p-1 bg-zinc-900 rounded-xl border border-zinc-800 self-start sm:self-auto">
            {soundtrackData.albums.map((album, idx) => (
              <button
                key={album.albumId || idx}
                onClick={() => {
                  setActiveAlbumIndex(idx);
                  setCurrentTrackIndex(null);
                  setIsPlaying(false);
                  if (audioRef.current) audioRef.current.src = "";
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeAlbumIndex === idx
                    ? "bg-red-600 text-white shadow-md"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {album.albumType === "score" ? "Original Score" : "Soundtrack"}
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
              className="object-cover group-hover:scale-105 transition-transform duration-500"
            />
          ) : (
            <Disc3 size={48} className="text-zinc-600 animate-spin-slow" />
          )}
        </div>

        <div className="flex-1 text-center md:text-left space-y-2">
          <div className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wider uppercase bg-red-500/10 text-red-400 border border-red-500/20">
            {activeAlbum.albumType === "score" ? "Original Score" : "Official Album"}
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
            {activeAlbum.releaseDate && <span>Released: {activeAlbum.releaseDate}</span>}
            {activeAlbum.totalTracks > 0 && <span>• {activeAlbum.totalTracks} Tracks</span>}
            {activeAlbum.recordLabel && <span>• {activeAlbum.recordLabel}</span>}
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
                  <span className="text-zinc-500 font-mono text-xs w-5 text-right">
                    {String(track.trackNumber).padStart(2, "0")}
                  </span>

                  {track.previewUrl ? (
                    <button
                      onClick={() => handlePlayTrack(idx)}
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-90 ${
                        isThisPlaying
                          ? "bg-red-600 text-white"
                          : "bg-zinc-800 hover:bg-zinc-700 text-zinc-300"
                      }`}
                      aria-label={isThisPlaying ? "Pause" : "Play Preview"}
                    >
                      {isThisPlaying ? <Pause size={14} /> : <Play size={14} className="ml-0.5" />}
                    </button>
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-zinc-800/50 flex items-center justify-center shrink-0 text-zinc-600">
                      <Music size={14} />
                    </div>
                  )}

                  <div className="min-w-0">
                    <p className={`text-sm font-semibold truncate ${isThisPlaying ? "text-red-400" : "text-white"}`}>
                      {track.title}
                    </p>
                    <p className="text-xs text-zinc-400 truncate">
                      {track.artists?.join(", ") || activeAlbum.composers?.[0]?.name || "Original Motion Picture"}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 ml-4">
                  {track.previewUrl && (
                    <span className="hidden sm:inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-800 text-zinc-400 border border-zinc-700/60">
                      Preview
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
```

---

## 8. Page Integration (`app/movie/[id]/page.js`)

In Next.js App Router, the movie page is a Server Component. Here is how to incorporate the music pipeline:

### 1. Import helper and UI component
```javascript
import MusicSection from "@/components/movie/MusicSection";
import { getMovieSoundtrackData } from "@/lib/music";
```

### 2. Fetch soundtrack data in parallel with other movie metadata
```javascript
// Inside MoviePage({ params })
const [movie, credits, videos, providers] = await Promise.all([
  getMovieOrTv(rawId),
  getCredits(rawId),
  getVideos(rawId),
  getWatchProviders(rawId),
]);

// Fetch soundtrack (or execute inside Promise.all above)
const soundtrackData = await getMovieSoundtrackData({
  movieId: movie.id,
  movieTitle: movie.title,
  releaseDate: movie.release_date,
  credits,
});
```

### 3. Place `<MusicSection>` in JSX layout
Place the music section between **Cast** and **Gallery / Recommendations**:
```jsx
{/* Cast Section */}
{topActors.length > 0 && ( ... )}

{/* Music Albums & Soundtrack Section */}
{soundtrackData && <MusicSection soundtrackData={soundtrackData} />}

{/* Seasons list (TV Shows only) */}
{movie.media_type === "tv" && ( ... )}

{/* Gallery/Screenshots */}
{movie.images?.backdrops?.length > 0 && ( ... )}
```

---

## 9. SEO & Structured Data (`MusicAlbum` / `MusicRecording`)

To boost SEO rankings for queries like `"[Movie Name] soundtrack"` or `"[Movie Name] songs"`, generate a `MusicAlbum` Schema.org JSON-LD object:

```javascript
// In app/movie/[id]/page.js
const musicSchema = soundtrackData?.albums?.[0] ? {
  "@context": "https://schema.org",
  "@type": "MusicAlbum",
  "name": soundtrackData.albums[0].title,
  "byArtist": soundtrackData.albums[0].composers?.map(c => ({
    "@type": "Person",
    "name": c.name
  })),
  "numTracks": soundtrackData.albums[0].totalTracks,
  "track": soundtrackData.albums[0].tracks?.map((track, i) => ({
    "@type": "MusicRecording",
    "position": track.trackNumber || (i + 1),
    "name": track.title,
    "duration": `PT${Math.floor((track.durationMs || 0) / 1000)}S`,
  }))
} : null;

// Render alongside existing JsonLd:
{musicSchema && <JsonLd data={musicSchema} />}
```

---

## 10. Edge Cases & Error Handling

1. **Movies Without Commercial Soundtracks**:
   - For obscure or independent films where no iTunes album is found, gracefully fallback to displaying the **Original Music Composer** credit from TMDB with a direct link to YouTube Music search results.
2. **Regional Cinema Titles (e.g., Telugu, Hindi, Tamil, Korean, Japanese)**:
   - In some cases, localized titles on TMDB differ from streaming store titles.
   - Solution: Use `movie.original_title` if the localized `movie.title` query returns 0 album results.
3. **CORS / Audio Playback Restrictions**:
   - Apple Music / iTunes preview URLs are served over SSL (`https://audio-ssl.itunes.apple.com`) with permissive CORS headers, allowing HTML5 `<audio>` tags to play without proxying.
4. **Rate Limiting & Cold Starts**:
   - Cache results in MongoDB with a 14-day validity window.
   - Use Next.js React `cache()` and ISR (`export const revalidate = 3600`) so subsequent visitors get instant responses.

---

## 11. Step-by-Step Implementation Plan

| Step | Phase | Task Description | Files Affected |
|:---|:---|:---|:---|
| **Step 1** | **Data Model** | Create Mongoose Schema for `MovieSoundtrack` with TTL & Indexes | `models/MovieSoundtrack.js` |
| **Step 2** | **Music Lib** | Implement `extractMusicCrew`, iTunes querying, caching, and fallback logic | `lib/music.js` |
| **Step 3** | **API Route** | Create REST endpoint for soundtrack data retrieval & curation | `app/api/movies/[id]/music/route.js` |
| **Step 4** | **UI Components** | Develop `MusicSection.js`, tracklist rows, and HTML5 preview player | `components/movie/MusicSection.js` |
| **Step 5** | **Page Integration** | Integrate `getMovieSoundtrackData` into `app/movie/[id]/page.js` | `app/movie/[id]/page.js` |
| **Step 6** | **SEO Schema** | Add `MusicAlbum` and `MusicRecording` JSON-LD structured data | `app/movie/[id]/page.js` |
| **Step 7** | **Verification** | Test with popular movies (e.g., *Oppenheimer*, *Dune*, *RRR*, *Interstellar*) | Browser / Dev testing |

---

## 12. Environment Variables & Verification

### Optional Environment Variables:
No new environment variables are strictly required to start—iTunes Search API works out of the box with zero keys!

If Spotify integration is desired later:
```env
# Optional Spotify Web API
SPOTIFY_CLIENT_ID=your_spotify_client_id
SPOTIFY_CLIENT_SECRET=your_spotify_client_secret
```

### Verification Checklist:
- [ ] Running `npm run build` succeeds without lint or type errors.
- [ ] Navigating to `/movie/dune-part-two-693134` shows the "Soundtrack & Songs" section.
- [ ] Clicking the Play button plays the 30-second audio preview.
- [ ] Tab switching between "Original Score" and "Soundtrack" works smoothly.
- [ ] Structured data testing tool validates the `MusicAlbum` JSON-LD schema.
