import { NextResponse } from "next/server";
import { getMovieSoundtrackData } from "@/lib/music";
import { parseMovieSlug } from "@/utils/slugify";

export async function GET(request, { params }) {
  try {
    const resolvedParams = await params;
    const rawId = resolvedParams?.id;
    const { id: numericId } = parseMovieSlug(rawId);

    if (!numericId) {
      return NextResponse.json(
        { success: false, error: "Invalid movie ID" },
        { status: 400 }
      );
    }

    const isTv = numericId < 0;
    const realId = isTv ? -numericId : numericId;
    const tmdbPath = isTv
      ? `/tv/${realId}?append_to_response=credits`
      : `/movie/${realId}?append_to_response=credits`;

    const tmdbRes = await fetch(`https://api.themoviedb.org/3${tmdbPath}`, {
      headers: {
        Authorization: `Bearer ${process.env.TMDB_API_KEY}`,
        accept: "application/json",
      },
      next: { revalidate: 3600 },
    });

    if (!tmdbRes.ok) {
      return NextResponse.json(
        { success: false, error: "Movie not found on TMDB" },
        { status: 404 }
      );
    }

    const movie = await tmdbRes.json();
    const soundtrackData = await getMovieSoundtrackData({
      movieId: numericId,
      movieTitle: movie.name || movie.title,
      mediaType: isTv ? "tv" : "movie",
      releaseDate: movie.first_air_date || movie.release_date,
      credits: movie.credits,
    });

    return NextResponse.json({
      success: true,
      movieId: numericId,
      movieTitle: movie.name || movie.title,
      albums: soundtrackData?.albums || [],
    });
  } catch (error) {
    console.error("Error in GET /api/movies/[id]/music:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch soundtrack data" },
      { status: 500 }
    );
  }
}
