import { connectDB } from "@/lib/mongodb";
import CuratedCollection from "@/models/CuratedCollection";
import User from "@/models/User";
import UserCuratedCollection from "@/models/UserCuratedCollection";
import { CURATED_COLLECTION_DEFS } from "@/lib/curatedCollectionsData";
import { fetchMovieDetails, tmdbRequest } from "@/lib/tmdb";

async function fetchItemsFromDiscover(path, limit = 20, tvItems = false) {
  const res = await tmdbRequest(`${path}${path.includes("?") ? "&" : "?"}page=1`);
  if (!res.ok) return [];
  const data = await res.json();
  const results = (data.results || []).slice(0, limit);
  return results.map((item) => {
    if (tvItems || item.name) return -Math.abs(item.id);
    return item.id;
  });
}

async function resolveDefinitionItems(def) {
  if (def.items?.length) return def.items;
  if (!def.discoverPath) return [];
  return fetchItemsFromDiscover(def.discoverPath, def.limit || 20, def.tvItems);
}

export function buildTmdbImageUrl(path, size = "w780") {
  if (!path) return "";
  return `https://image.tmdb.org/t/p/${size}${path}`;
}

/** Resolve a valid cover from the first available title in the collection. */
export async function resolveCoverImage(items = []) {
  for (const id of items.slice(0, 6)) {
    const detail = await fetchMovieDetails(id);
    if (!detail) continue;
    if (detail.backdrop_path) return buildTmdbImageUrl(detail.backdrop_path);
    if (detail.poster_path) return buildTmdbImageUrl(detail.poster_path);
  }
  return "";
}

async function refreshCollectionCovers() {
  const collections = await CuratedCollection.find({ coverResolved: { $ne: true } }).lean();
  for (const col of collections) {
    if (!col.items?.length) continue;
    const coverImage = await resolveCoverImage(col.items);
    await CuratedCollection.updateOne(
      { _id: col._id },
      { $set: { coverImage: coverImage || "", coverResolved: true } }
    );
  }
}

const SEED_CHECK_TTL_MS = 5 * 60 * 1000;
let seededUntil = 0;
let seedingPromise = null;

export async function ensureCuratedCollectionsSeeded() {
  if (Date.now() < seededUntil) return;
  if (!seedingPromise) {
    seedingPromise = seedCuratedCollections().then(() => {
      seededUntil = Date.now() + SEED_CHECK_TTL_MS;
    }).finally(() => {
      seedingPromise = null;
    });
  }
  return seedingPromise;
}

async function seedCuratedCollections() {
  await connectDB();
  const definitions = CURATED_COLLECTION_DEFS;
  const existingCollections = await CuratedCollection.find({
    slug: { $in: definitions.map((def) => def.slug) },
  }).select("slug itemsVersion mediaType tags featured popularity").lean();
  const bySlug = new Map(existingCollections.map((col) => [col.slug, col]));

  for (const def of definitions) {
    const existing = bySlug.get(def.slug);

    if (existing) {
      if (def.itemsVersion != null && existing.itemsVersion !== def.itemsVersion && def.items?.length) {
        const filteredItems = def.items.filter(Boolean);
        await CuratedCollection.updateOne(
          { slug: def.slug },
          {
            $set: {
              title: def.title,
              description: def.description,
              items: filteredItems,
              totalItems: filteredItems.length,
              mediaType: def.mediaType || existing.mediaType,
              tags: def.tags || existing.tags,
              featured: def.featured ?? existing.featured,
              popularity: def.popularity ?? existing.popularity,
              plannedTitles: def.plannedTitles || [],
              itemsVersion: def.itemsVersion,
              coverResolved: false,
            },
          }
        );
      }
      continue;
    }

    const items = await resolveDefinitionItems(def);
    const filteredItems = items.filter(Boolean);
    // A temporary TMDB failure should not permanently seed an empty collection.
    if (def.discoverPath && !filteredItems.length) continue;
    const coverImage = await resolveCoverImage(filteredItems);

    // Atomic insert: another server instance may have seeded the same slug.
    await CuratedCollection.updateOne({ slug: def.slug }, { $setOnInsert: {
      slug: def.slug,
      title: def.title,
      description: def.description,
      coverImage,
      coverResolved: Boolean(coverImage),
      category: def.category,
      tags: def.tags || [],
      items: filteredItems,
      totalItems: filteredItems.length,
      mediaType: def.mediaType || "movie",
      createdBy: "system",
      featured: def.featured || false,
      popularity: def.popularity || 0,
      plannedTitles: def.plannedTitles || [],
      itemsVersion: def.itemsVersion || 1,
    } }, { upsert: true });
  }

  await refreshCollectionCovers();
}

export function computeCollectionProgress(watchedMovies = [], items = []) {
  const watchedSet = new Set(watchedMovies);
  const watchedItems = items.filter((id) => watchedSet.has(id));
  const total = items.length;
  const watchedCount = watchedItems.length;
  const progressPercentage = total > 0 ? Math.round((watchedCount / total) * 100) : 0;
  const nextUnwatched = items.find((id) => !watchedSet.has(id)) ?? null;

  return { watchedCount, totalCount: total, progressPercentage, watchedItems, nextUnwatched };
}

const POKEMON_TV_TITLES = [
  "Pokémon: Indigo League",
  "Pokémon: Adventures in the Orange Islands",
  "Pokémon: The Johto Journeys",
  "Pokémon: Johto League Champions",
  "Pokémon: Master Quest",
  "Pokémon: Advanced",
  "Pokémon: Advanced Challenge",
  "Pokémon: Advanced Battle",
  "Pokémon: Battle Frontier",
  "Pokémon: Diamond and Pearl",
  "Pokémon: DP Battle Dimension",
  "Pokémon: DP Galactic Battles",
  "Pokémon: DP Sinnoh League Victors",
  "Pokémon: Black & White",
  "Pokémon BW: Rival Destinies",
  "Pokémon BW: Adventures in Unova",
  "Pokémon: XY",
  "Pokémon: XY Kalos Quest",
  "Pokémon: XYZ",
  "Pokémon: Sun & Moon",
  "Pokémon: Sun & Moon: Ultra Adventures",
  "Pokémon: Sun & Moon: Ultra Legends",
  "Pokémon: Journeys",
  "Pokémon: Master Journeys",
  "Pokémon: Ultimate Journeys",
  "Pokémon: Aim to Be a Pokémon Master",
  "Pokémon Horizons: The Series"
];

const POWER_RANGERS_TV_TITLES = [
  "Mighty Morphin Power Rangers: Season 1",
  "Mighty Morphin Power Rangers: Season 2",
  "Mighty Morphin Power Rangers: Season 3",
  "Power Rangers Zeo",
  "Power Rangers Turbo",
  "Power Rangers in Space",
  "Power Rangers Lost Galaxy",
  "Power Rangers Lightspeed Rescue",
  "Power Rangers Time Force",
  "Power Rangers Wild Force",
  "Power Rangers Ninja Storm",
  "Power Rangers Dino Thunder",
  "Power Rangers S.P.D.",
  "Power Rangers Mystic Force",
  "Power Rangers Operation Overdrive",
  "Power Rangers Jungle Fury",
  "Power Rangers RPM",
  "Power Rangers Samurai",
  "Power Rangers Super Samurai",
  "Power Rangers Megaforce",
  "Power Rangers Super Megaforce",
  "Power Rangers Dino Charge",
  "Power Rangers Dino Super Charge",
  "Power Rangers Ninja Steel",
  "Power Rangers Super Ninja Steel",
  "Power Rangers Beast Morphers: Season 1",
  "Power Rangers Beast Morphers: Season 2",
  "Power Rangers Dino Fury: Season 1",
  "Power Rangers Dino Fury: Season 2",
  "Power Rangers Cosmic Fury"
];

export async function resolveCollectionMovies(items = []) {
  let pokemonTvCount = 0;
  let powerRangersTvCount = 0;
  const resolved = await Promise.all(
    items.map(async (id, orderIndex) => {
      const detail = await fetchMovieDetails(id);
      if (!detail) return null;

      let title = detail.title;
      const isPokemonTv = id === -60572 || id === -327365 || id === -327367 || id === -220150;
      if (isPokemonTv) {
        if (pokemonTvCount < POKEMON_TV_TITLES.length) {
          title = POKEMON_TV_TITLES[pokemonTvCount];
        }
        pokemonTvCount++;
      }

      const isPowerRangersTv = id === -2328;
      if (isPowerRangersTv) {
        if (powerRangersTvCount < POWER_RANGERS_TV_TITLES.length) {
          title = POWER_RANGERS_TV_TITLES[powerRangersTvCount];
        }
        powerRangersTvCount++;
      }

      return {
        id: detail.id,
        title,
        overview: detail.overview,
        poster_path: detail.poster_path,
        backdrop_path: detail.backdrop_path,
        release_date: detail.release_date,
        vote_average: detail.vote_average,
        runtime: detail.runtime || detail.episode_run_time?.[0] || 0,
        media_type: detail.media_type || (id < 0 ? "tv" : "movie"),
        genres: detail.genres || [],
        orderIndex,
      };
    })
  );
  return resolved.filter(Boolean);
}

export function getTotalRuntime(movies = []) {
  return movies.reduce((sum, m) => sum + (m.runtime || 0), 0);
}

export function formatRuntime(minutes) {
  if (!minutes) return "—";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

export async function getUserSavedCuratedIds(userId) {
  if (!userId) return new Set();
  const saves = await UserCuratedCollection.find({ userId }).lean();
  return new Set(saves.map((s) => s.curatedCollectionId.toString()));
}

export async function getUserWatchedMovies(userId) {
  if (!userId) return [];
  const user = await User.findById(userId).select("watchedMovies").lean();
  return user?.watchedMovies || [];
}

export async function enrichCollectionList(collections, userId) {
  const [saves, watched] = await Promise.all([
    userId ? UserCuratedCollection.find({ userId }).select("curatedCollectionId personalBannerUrl personalItems").lean() : [],
    getUserWatchedMovies(userId),
  ]);
  const savesById = new Map(saves.map((save) => [save.curatedCollectionId.toString(), save]));

  return collections.map((col) => {
    const save = savesById.get(col._id.toString());
    const items = save?.personalItems?.length ? save.personalItems : col.items || [];
    const progress = computeCollectionProgress(watched, items);
    return {
      ...col,
      id: col._id?.toString(),
      saved: Boolean(save),
      bannerUrl: save?.personalBannerUrl || col.coverImage || "",
      isPersonalized: Boolean(save?.personalItems?.length || save?.personalBannerUrl),
      ...progress,
    };
  });
}

export async function enrichCollectionDetail(collection, userId) {
  const savedIds = await getUserSavedCuratedIds(userId);
  const watched = await getUserWatchedMovies(userId);
  const movies = await resolveCollectionMovies(collection.items || []);
  const progress = computeCollectionProgress(watched, collection.items || []);
  const watchedSet = new Set(watched);

  return {
    ...collection,
    id: collection._id?.toString(),
    movies: movies.map((m) => ({ ...m, watched: watchedSet.has(m.id) })),
    totalRuntime: getTotalRuntime(movies),
    totalRuntimeFormatted: formatRuntime(getTotalRuntime(movies)),
    saved: savedIds.has(collection._id.toString()),
    ...progress,
  };
}

export async function queryCuratedCollections({
  search = "",
  category = "",
  mediaType = "",
  sort = "popularity",
  featured,
}) {
  await ensureCuratedCollectionsSeeded();

  const filter = {};
  if (search) {
    filter.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { tags: { $regex: search, $options: "i" } },
    ];
  }
  if (category && category !== "all") filter.category = category;
  if (mediaType && mediaType !== "all") filter.mediaType = mediaType;
  if (featured === "true") filter.featured = true;

  const sortMap = {
    popularity: { popularity: -1, totalItems: -1 },
    title: { title: 1 },
    newest: { createdAt: -1 },
    size: { totalItems: -1 },
  };

  return CuratedCollection.find(filter)
    .sort(sortMap[sort] || sortMap.popularity)
    .lean();
}
