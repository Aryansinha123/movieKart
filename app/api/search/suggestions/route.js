import { NextResponse } from "next/server";
import { collectSuggestionResults } from "@/lib/search-suggestions.mjs";
import { GET as searchMovies } from "../../movies/search/route";
import { GET as searchCollections } from "../../curated-collections/route";
import { GET as searchSongs } from "../songs/route";
import { GET as searchUsers } from "../../users/search/route";

export async function GET(request) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("query") || "").trim();
  const home = url.searchParams.get("scope") === "home";
  let jobs = [];

  if (query.length >= 2) {
    jobs = [
      ["movies", searchMovies, "query", data => data],
      ["collections", searchCollections, "search", data => data.collections],
      ...(!home ? [
        ["songs", searchSongs, "query", data => data.songs],
        ["users", searchUsers, "q", data => data.users],
      ] : []),
    ];
  }
  // Reuse handlers in-process: no server-to-server HTTP.
  const result = await collectSuggestionResults(request, query, jobs);
  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}