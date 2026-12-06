import { connectDB } from "@/lib/mongodb";
import MovieSoundtrack from "@/models/MovieSoundtrack";

const CACHE_TTL_DAYS = 14;

/**
 * Extracts music crew (composers, music directors) from TMDB credits.
 */
export function extractMusicCrew(credits) {
  if (!credits?.crew) return [];
  const musicJobs = [
    "Original Music Composer",
    "Music",
    "Music Director",
    "Songs",
    "Theme Music Composer",
  ];
  const seen = new Set();
  const result = [];

  for (const member of credits.crew) {
    if (musicJobs.includes(member.job) && !seen.has(member.id)) {
      seen.add(member.id);
      result.push({
        name: member.name,
        tmdbPersonId: member.id,
        job: member.job,
      });
    }
  }
  return result;
}

/**
 * Clean title for higher search accuracy.
 */
function sanitizeSearchQuery(title) {
  return title
    .replace(/[^\w\s]/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Fetches soundtrack albums and tracks from the free, zero-key iTunes Search API.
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
      const fallbackTerm = encodeURIComponent(`${cleanTitle} OST`);
      const fallbackRes = await fetch(
        `https://itunes.apple.com/search?term=${fallbackTerm}&entity=album&limit=3`,
        { next: { revalidate: 86400 } }
      );
      if (!fallbackRes.ok) return null;
      const fallbackData = await fallbackRes.json();
      if (!fallbackData.results?.length) return null;
      searchData.results = fallbackData.results;
    }

    const candidateAlbums = searchData.results;
    const albums = [];

    for (const albumItem of candidateAlbums.slice(0, 2)) {
      const collectionId = albumItem.collectionId;
      if (!collectionId) continue;

      const lookupRes = await fetch(
        `https://itunes.apple.com/lookup?id=${collectionId}&entity=song&limit=100`,
        { next: { revalidate: 86400 } }
      );
      if (!lookupRes.ok) continue;
      const lookupData = await lookupRes.json();

      const trackItems =
        lookupData.results?.filter((r) => r.wrapperType === "track") || [];
      if (trackItems.length === 0) continue;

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
        releaseDate: albumItem.releaseDate
          ? albumItem.releaseDate.substring(0, 10)
          : null,
        recordLabel: albumItem.copyright || null,
        totalTracks: trackItems.length,
        composers: composers.map((c) => ({
          name: c.name,
          tmdbPersonId: c.tmdbPersonId,
        })),
        streamingUrls: {
          appleMusic: albumItem.collectionViewUrl || null,
          youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(
            albumItem.collectionName + " full album"
          )}`,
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
 * Get or fetch Movie Soundtrack with MongoDB caching.
 */
export async function getMovieSoundtrackData({
  movieId,
  movieTitle,
  mediaType = "movie",
  releaseDate,
  credits,
}) {
  if (!movieId || !movieTitle) return null;

  try {
    await connectDB();

    const existing = await MovieSoundtrack.findOne({ movieId }).lean();
    if (existing) {
      const isFresh =
        existing.isManuallyCurated ||
        Date.now() - new Date(existing.lastFetchedAt).getTime() <
          CACHE_TTL_DAYS * 24 * 60 * 60 * 1000;

      if (isFresh && existing.albums?.length > 0) {
        return JSON.parse(JSON.stringify(existing));
      }
    }

    const composers = extractMusicCrew(credits);
    const releaseYear = releaseDate ? releaseDate.substring(0, 4) : null;

    const albums = await fetchFromITunes(movieTitle, releaseYear, composers);

    if (!albums || albums.length === 0) {
      if (composers.length > 0) {
        const minimalData = {
          movieId,
          movieTitle,
          mediaType,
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
                appleMusic: null,
                youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(
                  movieTitle + " OST soundtrack"
                )}`,
              },
              tracks: [],
            },
          ],
          lastFetchedAt: new Date(),
        };

        const savedMinimal = await MovieSoundtrack.findOneAndUpdate(
          { movieId },
          minimalData,
          { upsert: true, returnDocument: "after" }
        ).lean();
        return JSON.parse(JSON.stringify(savedMinimal));
      }
      return null;
    }

    const soundtrackDoc = {
      movieId,
      movieTitle,
      mediaType,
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

    return JSON.parse(JSON.stringify(saved));
  } catch (error) {
    console.error(`Error in getMovieSoundtrackData for movie ${movieId}:`, error);
    return null;
  }
}
