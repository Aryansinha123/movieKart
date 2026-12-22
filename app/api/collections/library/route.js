import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import { getUserFromToken } from "@/lib/getUser";
import Collection from "@/models/Collection";
import SavedCollection from "@/models/SavedCollection";
import UserCuratedCollection from "@/models/UserCuratedCollection";
import CuratedCollection from "@/models/CuratedCollection";
import User from "@/models/User";
import {
  ensureCuratedCollectionsSeeded,
  computeCollectionProgress,
  enrichCollectionList,
} from "@/lib/curatedCollections";
import { buildTmdbImageUrl } from "@/lib/curatedCollections";

/** Unified library data for the Collections page. */
export async function GET(req) {
  try {
    await ensureCuratedCollectionsSeeded();
    await connectDB();

    const userData = getUserFromToken(req);
    if (!userData) {
      return NextResponse.json({ success: false, message: "Unauthorized" }, { status: 401 });
    }

    const user = await User.findById(userData.id).select("watchedMovies").lean();
    const watched = user?.watchedMovies || [];

    // User-created or collaborated collections
    const myCollections = await Collection.find({
      $or: [
        { ownerId: userData.id },
        { "collaborators.userId": userData.id }
      ]
    })
      .populate({ path: "ownerId", select: "username avatar" })
      .sort({ updatedAt: -1 })
      .lean();

    for (const c of myCollections) {
      if (!c.imageUrl && c.movies?.length > 0) {
        try {
          const firstMovieId = c.movies[0];
          const isTv = firstMovieId < 0;
          const realId = Math.abs(firstMovieId);
          const path = isTv ? `/tv/${realId}` : `/movie/${realId}`;
          const tmdbRes = await fetch(
            `https://api.themoviedb.org/3${path}?api_key=${process.env.TMDB_API_KEY}`
          );
          if (tmdbRes.ok) {
            const tmdbData = await tmdbRes.json();
            c.firstMoviePoster = tmdbData.poster_path;
          }
        } catch {
          // ignore
        }
      }
      const progress = computeCollectionProgress(watched, c.movies || []);
      const isOwner = c.ownerId?._id?.toString() === userData.id || c.ownerId?.toString() === userData.id;
      Object.assign(c, progress, {
        type: "user",
        href: `/collection/view/${c._id}`,
        isCollaborated: !isOwner,
        owner: c.ownerId,
      });
    }

    // Saved official curated collections
    const curatedSaves = await UserCuratedCollection.find({ userId: userData.id })
      .sort({ createdAt: -1 })
      .lean();
    const curatedIds = curatedSaves.map((s) => s.curatedCollectionId);
    const curatedDocs = await CuratedCollection.find({ _id: { $in: curatedIds } }).lean();
    const curatedById = new Map(curatedDocs.map((c) => [c._id.toString(), c]));

    const savedCurated = curatedSaves
      .map((save) => {
        const col = curatedById.get(save.curatedCollectionId.toString());
        if (!col) return null;
        const items =
          save.personalItems?.length > 0 ? save.personalItems : col.items || [];
        const progress = computeCollectionProgress(watched, items);
        return {
          ...col,
          id: col._id.toString(),
          type: "curated-saved",
          bannerUrl: save.personalBannerUrl || col.coverImage || "",
          saved: true,
          savedAt: save.createdAt,
          isPersonalized: Boolean(save.personalItems?.length || save.personalBannerUrl),
          href: `/collections/${col.slug}`,
          ...progress,
        };
      })
      .filter(Boolean);

    // Saved community collections
    const communitySaves = await SavedCollection.find({ userId: userData.id })
      .sort({ createdAt: -1 })
      .lean();
    const communityIds = communitySaves.map((s) => s.collectionId);
    const communityDocs = await Collection.find({ _id: { $in: communityIds } })
      .populate({ path: "ownerId", select: "username avatar" })
      .lean();
    const communityById = new Map(communityDocs.map((c) => [c._id.toString(), c]));

    const savedCommunity = communitySaves
      .map((save) => {
        const col = communityById.get(save.collectionId.toString());
        if (!col) return null;
        const items =
          save.personalItems?.length > 0 ? save.personalItems : col.movies || [];
        const progress = computeCollectionProgress(watched, items);
        return {
          ...col,
          type: "community-saved",
          bannerUrl: save.personalBannerUrl || col.bannerUrl || col.imageUrl || "",
          saved: true,
          savedAt: save.createdAt,
          isPersonalized: Boolean(save.personalItems?.length || save.personalBannerUrl),
          owner: col.ownerId,
          href: `/collection/view/${col._id}`,
          ...progress,
        };
      })
      .filter(Boolean);

    const savedCollections = [...savedCurated, ...savedCommunity].sort(
      (a, b) => new Date(b.savedAt) - new Date(a.savedAt)
    );

    const inProgress = savedCollections.filter(
      (c) => c.progressPercentage > 0 && c.progressPercentage < 100
    );

    // Discover sections
    const allCurated = await enrichCollectionList(
      await CuratedCollection.find().sort({ popularity: -1 }).lean(),
      userData.id
    );

    const featuredCollections = allCurated.filter((c) => c.featured);
    const trendingCollections = [...allCurated]
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, 8);
    const recommendedCollections = allCurated.filter((c) => !c.featured).slice(0, 8);

    const { searchParams } = new URL(req.url);
    const sort = searchParams.get("sort") || "trending";

    // Community trending/discover
    const pipeline = [
      {
        $match: {
          visibility: "public",
          movies: { $exists: true, $type: "array", $not: { $size: 0 } },
        },
      },
      {
        $addFields: {
          likesVal: { $ifNull: ["$likesCount", 0] },
          followersVal: { $ifNull: ["$followersCount", 0] },
          viewsVal: { $ifNull: ["$views", 0] },
          movieCount: { $size: "$movies" },
        },
      },
      {
        $addFields: {
          score: {
            $add: [
              { $multiply: ["$likesVal", 3] },
              { $multiply: ["$followersVal", 5] },
              { $multiply: ["$viewsVal", 0.1] },
              { $multiply: ["$movieCount", 0.05] },
            ],
          },
        },
      },
    ];

    if (sort === "liked" || sort === "most_liked") {
      pipeline.push({ $sort: { likesVal: -1, updatedAt: -1 } });
    } else if (sort === "newest") {
      pipeline.push({ $sort: { createdAt: -1 } });
    } else if (sort === "recently_updated") {
      pipeline.push({ $sort: { updatedAt: -1 } });
    } else {
      pipeline.push({ $sort: { score: -1, updatedAt: -1 } });
    }

    pipeline.push(
      { $limit: 12 },
      {
        $lookup: {
          from: "users",
          localField: "ownerId",
          foreignField: "_id",
          as: "ownerArr",
        },
      },
      {
        $addFields: {
          owner: { $arrayElemAt: ["$ownerArr", 0] },
        },
      },
      {
        $project: {
          ownerArr: 0,
          owner: { password: 0, email: 0 },
        },
      }
    );

    const communityTrending = await Collection.aggregate(pipeline);

    const communityCollections = communityTrending.map((c) => ({
      ...c,
      type: "community",
      href: `/collection/view/${c._id}`,
      totalItems: c.movies?.length || 0,
      title: c.name,
      coverImage: c.imageUrl || (c.firstMoviePoster ? buildTmdbImageUrl(c.firstMoviePoster, "w500") : ""),
    }));

    const categories = [...new Set(allCurated.map((c) => c.category))].sort();

    return NextResponse.json({
      success: true,
      myCollections,
      savedCollections,
      inProgress,
      featuredCollections,
      trendingCollections,
      recommendedCollections,
      communityCollections,
      categories,
    });
  } catch (error) {
    console.error("collections/library error:", error);
    return NextResponse.json({ success: false, message: error.message }, { status: 500 });
  }
}
