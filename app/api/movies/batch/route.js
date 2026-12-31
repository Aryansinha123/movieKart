import { NextResponse } from "next/server";
import { fetchMovieDetail } from "@/lib/recommendations";
import { fetchMovieDetailsBatch } from "@/lib/movie-batch.mjs";

/**
 * POST /api/movies/batch
 * Fetches TMDB movie details for an array of movie IDs in a single request.
 */
export async function POST(req) {
  try {
    const { ids } = await req.json();
    if (!Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json({ success: true, movies: [] });
    }

    const validMovies = await fetchMovieDetailsBatch(ids, fetchMovieDetail);

    return NextResponse.json({ success: true, movies: validMovies });
  } catch (error) {
    console.error("Batch movie details fetch error:", error);
    return NextResponse.json(
      { success: false, message: error.message || "Failed to fetch batch movies" },
      { status: 500 }
    );
  }
}
