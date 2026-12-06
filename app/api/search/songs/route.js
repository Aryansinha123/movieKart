import { NextResponse } from "next/server";
import { connectDB } from "@/lib/mongodb";
import MovieSoundtrack from "@/models/MovieSoundtrack";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query")?.trim();

    if (!query || query.length < 2) {
      return NextResponse.json({ songs: [] });
    }

    await connectDB();

    const regex = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

    const docs = await MovieSoundtrack.find({
      $or: [
        { "albums.tracks.title": regex },
        { "albums.title": regex },
      ],
    })
      .select("movieId movieTitle albums.title albums.coverUrl albums.tracks.title albums.tracks.artists")
      .limit(10)
      .lean();

    const songs = [];
    for (const doc of docs) {
      for (const album of doc.albums || []) {
        for (const track of album.tracks || []) {
          if (regex.test(track.title) || regex.test(album.title)) {
            songs.push({
              movieId: doc.movieId,
              movieTitle: doc.movieTitle,
              trackTitle: track.title,
              artists: track.artists?.join(", ") || "",
              albumTitle: album.title,
              coverUrl: album.coverUrl || null,
            });
            if (songs.length >= 5) break;
          }
        }
        if (songs.length >= 5) break;
      }
      if (songs.length >= 5) break;
    }

    return NextResponse.json({ songs });
  } catch (error) {
    console.error("Song search error:", error);
    return NextResponse.json({ songs: [] }, { status: 500 });
  }
}
