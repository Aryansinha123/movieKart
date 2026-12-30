// Keep the preview deterministic: never use CSS clipping/line-clamp for episode text.
export function episodeOverviewPreview(overview, limit = 150) {
  const fullText = typeof overview === "string" ? overview.trim() : "";
  const characters = Array.from(fullText);
  if (characters.length <= limit) return { fullText, preview: fullText, truncated: false };

  const prefix = characters.slice(0, limit).join("");
  const boundary = prefix.search(/\s+\S*$/);
  // Prefer a complete word, except when an unusually long word would hide nearly everything.
  const preview = boundary >= Math.floor(limit / 2) ? prefix.slice(0, boundary).trimEnd() : prefix.trimEnd();
  return { fullText, preview, truncated: true };
}
