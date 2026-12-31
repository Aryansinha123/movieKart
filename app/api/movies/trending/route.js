import { NextResponse } from "next/server";

import { fetchPublicTmdb, PUBLIC_TMDB_RESPONSE_OPTIONS } from "@/lib/tmdb-public-cache.mjs";
import { mapTmdbResult } from "@/lib/tmdb";

export async function GET() {
  try {
    if (!process.env.TMDB_API_KEY) {
      return NextResponse.json(
        { success: false, message: "TMDB API key is missing." },
        { status: 500 }
      );
    }

    const response = await fetchPublicTmdb("/trending/all/week", { retries: 2, timeoutMs: 8000 });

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

    const data = await response.json();

    if (data.results) {
      data.results = data.results.map(mapTmdbResult).filter(Boolean);
    }

    return NextResponse.json(data, PUBLIC_TMDB_RESPONSE_OPTIONS);
  } catch (error) {
    console.log("TMDB ERROR:", error);

    const isAbort = error?.name === "AbortError";
    return NextResponse.json(
      {
        success: false,
        message: isAbort ? "TMDB request timed out." : error?.message || "TMDB request failed.",
      },
      { status: 502 }
    );
  }
}