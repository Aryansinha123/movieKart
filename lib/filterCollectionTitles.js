// Search is intentionally limited to the titles already in this collection.
export function filterCollectionTitles(movies, query) {
  const normalize = (value) => String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const normalized = normalize(query);
  if (!normalized) return movies ?? [];
  const words = normalized.split(/\s+/);
  return (movies ?? []).filter((movie) => {
    const haystack = normalize([
      movie.title, movie.name, movie.original_title, movie.original_name,
      movie.release_date, movie.first_air_date,
      ...(movie.genres ?? []).map((genre) => typeof genre === "string" ? genre : genre.name),
    ].filter(Boolean).join(" "));
    return words.every((word) => haystack.includes(word));
  });
}
