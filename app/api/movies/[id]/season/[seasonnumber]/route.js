import { NextResponse } from "next/server";

import { fetchPublicTmdb, PUBLIC_TMDB_RESPONSE_OPTIONS } from "@/lib/tmdb-public-cache.mjs";

export async function GET(req, context) {
  try {
    const params = await context.params;
    const id = params.id;
    const seasonNumber = params.seasonNumber || params.seasonnumber;
    console.log("[SeasonRoute] GET called with id:", id, "seasonNumber:", seasonNumber);

    const numericId = parseInt(id, 10);
    // TV show ID in our system is represented as a negative number
    const realId = Math.abs(numericId);

    if (!process.env.TMDB_API_KEY) {
      return NextResponse.json(
        { success: false, message: "TMDB API key is missing." },
        { status: 500 }
      );
    }

    const response = await fetchPublicTmdb(`/tv/${realId}/season/${seasonNumber}?append_to_response=credits`, { retries: 2, timeoutMs: 8000 });

    if (!response.ok) {
      return NextResponse.json(
        { success: false, message: "Failed to fetch season details from TMDB." },
        { status: response.status }
      );
    }

    const data = await response.json();
    return NextResponse.json(data, PUBLIC_TMDB_RESPONSE_OPTIONS);
  } catch (error) {
    console.error("Season Details API Error:", error);
    return NextResponse.json({
      success: false,
      message: error?.message || "Failed to fetch season details.",
    }, { status: 500 });
  }
}
