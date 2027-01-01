export function slugify(text) {
  if (!text) return "";
  return text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")     // Replace spaces with -
    .replace(/[^\w-]+/g, "")   // Remove all non-word chars
    .replace(/--+/g, "-")     // Replace multiple - with single -
    .replace(/^-+|-+$/g, ""); // Remove leading/trailing -
}

export function getMovieUrl(id, title) {
  if (!id) return "/movie";
  const cleanTitle = title ? slugify(title) : "";
  if (!cleanTitle) return `/movie/${id}`;
  return `/movie/${cleanTitle}-${id}`;
}

export function getPersonUrl(id, name) {
  if (!name) return `/${id}`;
  return `/${slugify(name)}`;
}

export function parseMovieSlug(slug) {
  if (!slug) return { id: null, titleSlug: "" };

  // Resolve bare signed IDs before the suffix pattern: -18165 is TV, not movie.
  if (/^-?\d+$/.test(slug)) {
    const id = Number(slug);
    return { id: Number.isSafeInteger(id) && id !== 0 ? id : null, titleSlug: "" };
  }

  // Match the ID at the end of the slug. Supports positive/negative numbers.
  const match = slug.match(/-(-?\d+)$/);
  if (match) {
    const parsedId = Number(match[1]);
    const id = Number.isSafeInteger(parsedId) && parsedId !== 0 ? parsedId : null;
    const titleSlug = slug.substring(0, match.index);
    return { id, titleSlug };
  }

  return { id: null, titleSlug: slug };
}
