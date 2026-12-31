import { NextResponse } from "next/server";
import { mapTmdbResult } from "@/lib/tmdb";

import { fetchPublicTmdb, PUBLIC_TMDB_RESPONSE_OPTIONS } from "@/lib/tmdb-public-cache.mjs";

export async function GET(req, context) {
  try {
    const params = await context.params;

    const idStr = params.id;
    const numericId = parseInt(idStr, 10);
    const isTv = numericId < 0;
    const realId = isTv ? -numericId : numericId;
    const path = isTv ? `/tv/${realId}` : `/movie/${realId}`;

    if (!process.env.TMDB_API_KEY) {
      return NextResponse.json(
        { success: false, message: "TMDB API key is missing." },
        { status: 500 }
      );
    }

    const response = await fetchPublicTmdb(path, { retries: 2, timeoutMs: 8000 });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return NextResponse.json(
        {
          success: false,
          message: "TMDB request failed.",
          status: response.status,
          details: text ? text.slice(0, 500) : undefined,
        },
        { status: 502 }
      );
    }

    const data = await response.json().catch(() => null);
    if (!data) {
      return NextResponse.json(
        { success: false, message: "Invalid TMDB response." },
        { status: 502 }
      );
    }

    return NextResponse.json(mapTmdbResult({ ...data, media_type: isTv ? "tv" : "movie" }), PUBLIC_TMDB_RESPONSE_OPTIONS);
  } catch (error) {
    console.log("TMDB ERROR:", error);

    const isAbort = error?.name === "AbortError";
    return NextResponse.json({
      success: false,
      message: isAbort ? "TMDB request timed out." : error?.message || "TMDB request failed.",
    });
  }
}