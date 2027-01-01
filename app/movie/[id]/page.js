import Image from "next/image";
import Link from "next/link";
import { permanentRedirect, notFound } from "next/navigation";
import { cache } from "react";

import { getImagePath } from "@/utils/imagePath";
import WatchlistButton from "@/components/movie/WatchListButton";
import WatchedButton from "@/components/movie/WatchedButton";
import FavoriteButton from "@/components/movie/FavoriteButton";
import ReviewsSection from "@/components/movie/ReviewsSection";
import CollectionPicker from "@/components/collection/CollectionPicker";
import WhereToWatch from "@/components/movie/WhereToWatch";
import { parseWatchProviders } from "@/lib/ottProviders";
import { Star, Check, Heart, ArrowDown } from "lucide-react";
import { getPersonUrl, getMovieUrl, parseMovieSlug } from "@/utils/slugify";
import Recommendations from "@/components/movie/Recommendations";
import SeasonsList from "@/components/movie/SeasonsList";
import ExpandableOverview from "@/components/movie/ExpandableOverview";
import ExpandableSeriesDescription from "@/components/movie/ExpandableSeriesDescription";
import ScrollToCastButton from "@/components/movie/ScrollToCastButton";
import { SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE } from "@/lib/seo.config";
import { movieSeoMetadata, movieStructuredData, resolveLegacyTitleSlug } from "@/lib/movie-seo.mjs";
import { fetchPublicTmdb } from "@/lib/tmdb-public-cache.mjs";
import JsonLd from "@/components/JsonLd";
import GallerySection from "@/components/movie/GallerySection";
import MusicSection from "@/components/movie/MusicSection";
import { getMovieSoundtrackData } from "@/lib/music";

// ISR: Revalidate pages every hour
export const revalidate = 3600;

// Dynamic fetching with retry helper
async function fetchWithRetry(url, init, { retries = 2, timeoutMs = 8000 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      clearTimeout(timeoutId);
      return res;
    } catch (err) {
      clearTimeout(timeoutId);
      lastError = err;
      const isAbort = err?.name === "AbortError" || err?.cause?.name === "AbortError";
      const isConnReset = err?.cause?.code === "ECONNRESET" || err?.code === "ECONNRESET";
      const isTypeError = err?.name === "TypeError";
      const isRetryable = isAbort || isConnReset || isTypeError;
      if (!isRetryable || attempt === retries) break;
      const backoffMs = 250 * 2 ** attempt;
      await new Promise((r) => setTimeout(r, backoffMs));
    }
  }
  throw lastError;
}

// Fetch raw details directly by numeric TMDB ID with React cache deduplication
const fetchDetailsDirectly = cache(async (id) => {
  if (!process.env.TMDB_API_KEY) throw new Error("TMDB_API_KEY is missing");
  const isTv = id < 0;
  const realId = Math.abs(id);
  const path = "/" + (isTv ? "tv" : "movie") + "/" + realId + "?append_to_response=images,keywords,credits";
  const res = await fetchPublicTmdb(path, { retries: 2, timeoutMs: 8000 });
  if (res.status === 404) return null;
  // A temporary TMDB outage must not turn a real indexed page into a cached 404.
  if (!res.ok) throw new Error("TMDB title lookup failed (" + res.status + ")");
  const data = await res.json();
  if (!data?.name && !data?.title) throw new Error("TMDB returned no title");
  return {
    ...data,
    id,
    title: data.name || data.title,
    release_date: data.first_air_date || data.release_date,
    media_type: isTv ? "tv" : "movie",
    runtime: isTv ? (data.episode_run_time?.[0] || 0) : data.runtime,
  };
});

// Resolve canonical URLs and unique title-only legacy sitemap URLs.
const getMovieOrTv = cache(async (rawId) => {
  if (!rawId) return null;
  const { id } = parseMovieSlug(rawId);
  const resolvedId = id ?? await resolveLegacyTitleSlug(rawId);
  return resolvedId !== null ? fetchDetailsDirectly(resolvedId) : null;
});

// Additional credits, videos, and watch providers fetchers
async function getVideos(idStr) {
  if (!process.env.TMDB_API_KEY) return null;
  try {
    const numericId = parseInt(idStr, 10);
    const isTv = numericId < 0;
    const realId = isTv ? -numericId : numericId;
    const path = isTv ? `/tv/${realId}/videos` : `/movie/${realId}/videos`;

    const res = await fetchWithRetry(`https://api.themoviedb.org/3${path}`, {
      headers: { Authorization: `Bearer ${process.env.TMDB_API_KEY}`, accept: "application/json" },
      next: { revalidate: 3600 },
    });
    return res.ok ? await res.json() : null;
  } catch (err) {
    return null;
  }
}

function CastGrid({ cast }) {
  return (
    <div className="mt-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
      {cast.map((person) => (
        <Link
          key={person.credit_id ?? person.cast_id ?? `${person.id}-${person.character}`}
          href={getPersonUrl(person.id, person.name)}
          prefetch={false}
          className="group min-w-0 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900/40 transition-colors hover:border-red-500/50"
        >
          {person.profile_path ? (
            <Image
              src={getImagePath(person.profile_path)}
              alt=""
              width={300}
              height={450}
              sizes="(min-width: 1024px) 180px, (min-width: 768px) 25vw, 50vw"
              className="h-[210px] w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-[210px] w-full items-center justify-center bg-zinc-800 text-sm text-zinc-400">
              No Image
            </div>
          )}
          <div className="p-3 break-words">
            <p className="text-sm font-semibold">{person.name}</p>
            {person.original_name && person.original_name !== person.name && (
              <p className="mt-1 text-xs text-zinc-500">{person.original_name}</p>
            )}
            {person.character && (
              <p className="mt-1 text-xs text-zinc-400">as {person.character}</p>
            )}
          </div>
        </Link>
      ))}
    </div>
  );
}

async function getCredits(idStr) {
  if (!process.env.TMDB_API_KEY) return null;
  try {
    const numericId = parseInt(idStr, 10);
    const isTv = numericId < 0;
    const realId = isTv ? -numericId : numericId;
    const path = isTv ? `/tv/${realId}/credits` : `/movie/${realId}/credits`;

    const res = await fetchWithRetry(`https://api.themoviedb.org/3${path}`, {
      headers: { Authorization: `Bearer ${process.env.TMDB_API_KEY}`, accept: "application/json" },
      next: { revalidate: 3600 },
    });
    return res.ok ? await res.json() : null;
  } catch (err) {
    return null;
  }
}

async function getWatchProviders(idStr) {
  if (!process.env.TMDB_API_KEY) return null;
  try {
    const numericId = parseInt(idStr, 10);
    const isTv = numericId < 0;
    const realId = isTv ? -numericId : numericId;
    const path = isTv ? `/tv/${realId}/watch/providers` : `/movie/${realId}/watch/providers`;

    const res = await fetchWithRetry(`https://api.themoviedb.org/3${path}`, {
      headers: { Authorization: `Bearer ${process.env.TMDB_API_KEY}`, accept: "application/json" },
      next: { revalidate: 3600 },
    });
    return res.ok ? await res.json() : null;
  } catch (err) {
    return null;
  }
}

// Every public canonical URL is generated and cached on first request (ISR).
// Avoid fetching dozens of title pages, soundtracks, and providers at build time.
// This also removes the former TV pre-render bug (positive ID in movie namespace).
export function generateStaticParams() {
  return [];
}

// Unique server-rendered metadata and canonical signed-id URLs for every title.
export async function generateMetadata({ params }) {
  const { id: rawId } = await params;
  const movie = await getMovieOrTv(rawId);
  if (!movie) return { title: "Title not found", robots: { index: false, follow: true } };
  return movieSeoMetadata(movie, SITE_URL, SITE_NAME, DEFAULT_OG_IMAGE);
}

export default async function MoviePage({ params }) {
  const resolvedParams = await params;
  const rawId = resolvedParams?.id;
  const movie = await getMovieOrTv(rawId);

  // If movie exists, and the current route is not the canonical slug, redirect (308)
  if (movie) {
    const canonicalUrl = getMovieUrl(movie.id, movie.title);
    const canonicalSlug = canonicalUrl.split("/").pop();
    if (rawId !== canonicalSlug) {
      permanentRedirect(canonicalUrl);
    }
  }

  if (!movie) {
    notFound();
  }

  const [credits, watchProvidersRes, videosRes] = await Promise.all([
    movie.credits ?? getCredits(movie.id),
    getWatchProviders(movie.id),
    getVideos(movie.id),
  ]);
  const soundtrackData = await getMovieSoundtrackData({
    movieId: movie.id,
    movieTitle: movie.title,
    mediaType: movie.media_type,
    releaseDate: movie.release_date,
    credits,
  });

  const youtubeVideos = Array.isArray(videosRes?.results)
    ? videosRes.results
        .filter(v => v.site === "YouTube")
        .sort((a, b) => {
          const aIsTrailer = a.type === "Trailer" ? 1 : 0;
          const bIsTrailer = b.type === "Trailer" ? 1 : 0;
          return bIsTrailer - aIsTrailer;
        })
    : [];

  const { providers, watchLink } = parseWatchProviders(watchProvidersRes, movie.title);
  const director = credits?.crew?.find((c) => c.job === "Director");
  const cast = Array.isArray(credits?.cast) ? credits.cast : [];

  // ─── JSON-LD Structured Data ──────────────────────────────────
  const mainSchema = movieStructuredData(movie, credits, SITE_URL);

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": SITE_URL,
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": movie.media_type === "tv" ? "TV Shows" : "Movies",
        "item": SITE_URL + "/discover",
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": movie.title,
        "item": `${SITE_URL}${getMovieUrl(movie.id, movie.title)}`,
      },
    ],
  };

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#0b0d17] via-[#090a10] to-[#0d0a14] text-white pb-10">
      <JsonLd data={mainSchema} />
      <JsonLd data={breadcrumbSchema} />
      {soundtrackData?.albums?.[0] && (
        <JsonLd
          data={{
            "@context": "https://schema.org",
            "@type": "MusicAlbum",
            "name": soundtrackData.albums[0].title,
            ...(soundtrackData.albums[0].composers?.length > 0 && {
              "byArtist": soundtrackData.albums[0].composers.map((c) => ({
                "@type": "Person",
                "name": c.name,
              })),
            }),
            "numTracks": soundtrackData.albums[0].totalTracks,
            ...(soundtrackData.albums[0].tracks?.length > 0 && {
              "track": soundtrackData.albums[0].tracks.map((track, i) => ({
                "@type": "MusicRecording",
                "position": track.trackNumber || i + 1,
                "name": track.title,
                "duration": `PT${Math.floor((track.durationMs || 0) / 1000)}S`,
              })),
            }),
          }}
        />
      )}


      {/* Backdrop Banner */}
      <div className="relative h-[35vh] sm:h-[50vh] md:h-[60vh] lg:h-[65vh] w-full overflow-hidden">
        {movie.backdrop_path ? (
          <Image
            src={getImagePath(movie.backdrop_path)}
            alt={`${movie.title} Backdrop Banner`}
            fill
            className="object-cover opacity-50"
            priority
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-b from-zinc-900 to-black" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0b0d17] via-[#0b0d17]/80 to-transparent z-10" />
        <div className="absolute inset-0 bg-gradient-to-b from-[#0b0d17]/60 via-transparent to-transparent z-10" />
      </div>

      {/* Movie Details Wrapper */}
      <div className="w-full max-w-6xl mx-auto px-6 md:px-10 pb-10 -mt-20 sm:-mt-28 md:-mt-36 lg:-mt-44 relative z-20">
        <div className="flex flex-col md:flex-row gap-8 items-center md:items-start">
          {movie.poster_path && (
            <div className="shrink-0 w-48 sm:w-56 md:w-64 lg:w-[300px] aspect-[2/3] relative shadow-2xl shadow-black/85 rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900">
              <Image
                src={getImagePath(movie.poster_path)}
                alt={`${movie.title} Poster Art`}
                fill
                sizes="(max-width: 640px) 192px, (max-width: 768px) 224px, (max-width: 1024px) 256px, 300px"
                className="object-cover"
                priority
              />
            </div>
          )}

          <div className="flex-1 text-center md:text-left pt-4 md:pt-12 lg:pt-16">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold text-white tracking-tight">
              {movie.title}
            </h1>

            {movie.tagline && (
              <p className="text-zinc-400 italic text-sm md:text-base lg:text-lg mt-2 font-medium">
                &ldquo;{movie.tagline}&rdquo;
              </p>
            )}

            {movie.media_type === "tv" ? (
              <ExpandableSeriesDescription overview={movie.overview} className="mt-4 max-w-2xl" />
            ) : (
              <ExpandableOverview overview={movie.overview} />
            )}

            {/* Director / Creator links */}
            {movie.media_type === "tv" && movie.created_by?.length > 0 ? (
              <div className="mt-4 text-sm md:text-base">
                <span className="text-zinc-500 font-semibold uppercase tracking-wider text-xs">Created By:</span>
                {movie.created_by.map((creator, index) => (
                  <Link 
                    key={creator.id}
                    href={getPersonUrl(creator.id, creator.name)}
                    className="ml-2 text-white font-bold hover:text-red-500 transition-colors"
                  >
                    {creator.name}{index < movie.created_by.length - 1 ? ", " : ""}
                  </Link>
                ))}
              </div>
            ) : director ? (
              <div className="mt-4 text-sm md:text-base">
                <span className="text-zinc-500 font-semibold uppercase tracking-wider text-xs">Director:</span>
                <Link 
                  href={getPersonUrl(director.id, director.name)}
                  className="ml-2 text-white font-bold hover:text-red-500 transition-colors"
                >
                  {director.name}
                </Link>
              </div>
            ) : null}

            {/* Metadata Stats */}
            <div className="flex flex-wrap justify-center md:justify-start gap-4 md:gap-6 mt-6 text-zinc-400 text-sm md:text-base font-medium">
              <p className="flex items-center gap-1.5 text-amber-400">
                <Star size={16} fill="currentColor" /> {movie.vote_average?.toFixed(1)}
              </p>
              <p>{movie.release_date?.substring(0, 4)}</p>

              {movie.media_type === "tv" ? (
                <>
                  <p>{movie.number_of_seasons} Seasons</p>
                  <p>{movie.number_of_episodes} Episodes</p>
                  {movie.runtime > 0 && <p>{movie.runtime} mins per episode</p>}
                </>
              ) : (
                <p>{movie.runtime} mins</p>
              )}

              {movie.adult && (
                <span className="px-1.5 py-0.5 rounded border border-red-500/50 text-red-500 text-[10px] font-bold">
                  18+
                </span>
              )}

              {movie.media_type === "tv" && movie.status && (
                <span className="px-2 py-0.5 rounded border border-cyan-500/50 text-cyan-400 text-[10px] font-bold uppercase tracking-wider bg-cyan-950/20">
                  Status: {movie.status}
                </span>
              )}
            </div>

            {movie.spoken_languages?.length > 0 && (
              <div className="mt-4 flex flex-wrap justify-center md:justify-start gap-x-4 gap-y-1 text-xs text-zinc-500 uppercase tracking-wider font-semibold">
                <div className="flex items-center gap-1.5">
                  <span>Languages:</span>
                  <span className="text-zinc-300">
                    {movie.spoken_languages.map(l => l.english_name || l.name).join(", ")}
                  </span>
                </div>
              </div>
            )}

            {/* Genres Tag List */}
            <div className="flex flex-wrap justify-center md:justify-start gap-2 mt-6">
              {movie.genres?.map((genre, idx) => {
                const pillColors = [
                  "bg-cyan-500/10 text-cyan-300 border-cyan-500/30",
                  "bg-purple-500/10 text-purple-300 border-purple-500/30",
                  "bg-rose-500/10 text-rose-300 border-rose-500/30",
                  "bg-amber-500/10 text-amber-300 border-amber-500/30",
                  "bg-emerald-500/10 text-emerald-300 border-emerald-500/30",
                ];
                return (
                  <span
                    key={genre.id}
                    className={`backdrop-blur-md px-3 py-1 md:px-4 md:py-1.5 rounded-full text-xs md:text-sm font-medium border ${pillColors[idx % pillColors.length]}`}
                  >
                    {genre.name}
                  </span>
                );
              })}
            </div>

            {movie.production_companies?.length > 0 && (
              <div className="mt-4 flex flex-wrap justify-center md:justify-start items-center gap-3">
                <span className="text-zinc-500 font-semibold uppercase tracking-wider text-xs">Production:</span>
                <div className="flex flex-wrap gap-2">
                  {movie.production_companies.slice(0, 3).map(company => (
                    <span key={company.id} className="px-2 py-0.5 rounded bg-zinc-900/60 border border-zinc-800/80 text-[10px] font-medium text-zinc-400">
                      {company.name}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <WhereToWatch providers={providers} watchLink={watchLink} variant="desktop" />

            <div className="flex flex-wrap justify-center md:justify-start gap-3 mt-8">
              <WatchlistButton movieId={movie.id} />
              <CollectionPicker movieId={movie.id} />
              <WatchedButton
                movieId={movie.id}
                className="bg-zinc-800 hover:bg-zinc-700 px-6 py-3 rounded-xl font-bold text-sm transition-all flex items-center gap-2 border border-zinc-700"
              >
                <Check size={18} />
                Watched
              </WatchedButton>
              <FavoriteButton
                movieId={movie.id}
                className="bg-pink-600/90 hover:bg-pink-600 px-6 py-3 rounded-xl font-bold text-sm transition-all flex items-center gap-2 border border-pink-500/30 shadow-lg shadow-pink-500/10"
              >
                <Heart size={18} />
                Favorite
              </FavoriteButton>
            </div>
          </div>
        </div>
      </div>

      <WhereToWatch providers={providers} watchLink={watchLink} variant="mobile" />

      {/* Videos Section */}
      {youtubeVideos.length > 0 && (
        <section id="videos-section" className="max-w-6xl mx-auto px-6 md:px-10 mt-10">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
            <h2 className="text-2xl font-bold flex items-center gap-3">
              Videos <span className="text-zinc-500 text-sm font-normal">({youtubeVideos.length})</span>
            </h2>
            {youtubeVideos.length > 7 && (
              <>
                <a
                  href="#cast"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 active:scale-95 transition-all text-xs font-bold text-white border border-zinc-700 shadow-lg shadow-black/20 self-start sm:self-auto"
                >
                  <ArrowDown size={14} className="animate-bounce" />
                  Scroll to Cast
                </a>
                {soundtrackData?.albums?.length > 0 && (
                  <a
                    href="#soundtrack"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-950/70 hover:bg-indigo-900/80 active:scale-95 transition-all text-xs font-bold text-indigo-200 border border-indigo-500/30 shadow-lg shadow-black/20 self-start sm:self-auto"
                  >
                    <ArrowDown size={14} className="animate-bounce" />
                    Scroll to Music
                  </a>
                )}
                <ScrollToCastButton />
              </>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {youtubeVideos.map((video) => (
                <div key={video.id} className="space-y-3">
                  <div className="aspect-video rounded-2xl overflow-hidden border border-zinc-800 bg-zinc-900 shadow-2xl">
                    <iframe
                      width="100%"
                      height="100%"
                      src={`https://www.youtube.com/embed/${video.key}`}
                      title={video.name}
                      frameBorder="0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full"
                    ></iframe>
                  </div>
                  <div className="px-2">
                    <h3 className="font-semibold text-sm truncate">{video.name}</h3>
                    <p className="text-[10px] text-zinc-500 uppercase tracking-widest mt-1">
                      {video.type}
                    </p>
                  </div>
                </div>
              ))}
          </div>
        </section>
      )}

      {/* Cast Section with structured profile links */}
      {cast.length > 0 ? (
        <section id="cast" className="max-w-6xl mx-auto px-6 md:px-10 pt-10 scroll-mt-20">
          <h2 className="text-2xl font-bold">Cast <span className="text-base font-normal text-zinc-400">({cast.length})</span></h2>
          <CastGrid cast={cast.slice(0, 12)} />
          {cast.length > 12 && (
            <details className="group/cast mt-4">
              <summary className="w-fit cursor-pointer rounded-lg border border-zinc-700 px-4 py-2 text-sm font-medium hover:border-red-500/50">
                <span className="group-open/cast:hidden">Show all cast ({cast.length})</span>
                <span className="hidden group-open/cast:inline">Show fewer cast members</span>
              </summary>
              <CastGrid cast={cast.slice(12)} />
            </details>
          )}
        </section>
      ) : null}

      {/* Music Albums & Soundtrack Section */}
      {soundtrackData && <MusicSection soundtrackData={soundtrackData} />}

      {/* Seasons list (TV Shows only) */}
      {movie.media_type === "tv" && movie.seasons?.length > 0 && (
        <section id="episodes" className="max-w-6xl mx-auto px-6 md:px-10 pt-10 scroll-mt-24">
          <h2 className="text-2xl font-bold mb-6">Seasons</h2>
          <SeasonsList key={movie.id} seasons={movie.seasons} seriesId={movie.id} />
        </section>
      )}

      {/* Gallery/Screenshots */}
      {movie.images?.backdrops?.length > 0 && (
        <GallerySection backdrops={movie.images.backdrops} movieTitle={movie.title} />
      )}

      {/* Recommendations & Reviews */}
      <Recommendations movieId={movie.id} />
      <ReviewsSection movieId={movie.id} />

      {/* Crawl depth footer panel for internal links */}
      <section className="max-w-6xl mx-auto px-6 md:px-10 pt-10 mt-10 border-t border-zinc-900">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500 mb-4">Discover More</h2>
        <div className="flex flex-wrap gap-4 text-xs font-semibold text-zinc-400">
          <Link href="/discover#movies" className="hover:text-red-500 transition-colors">Trending Movies</Link>
          <span>•</span>
          <Link href="/discover#tv" className="hover:text-red-500 transition-colors">Popular TV Shows</Link>
          <span>•</span>
          <Link href="/discover" className="hover:text-red-500 transition-colors">Discover More Titles</Link>
        </div>
      </section>
    </main>
  );
}
