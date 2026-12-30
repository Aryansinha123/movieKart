// Search suggestions use the newest six entries, while stored history can remain intact.
export function visibleRecentSearches(searches) {
  return Array.isArray(searches) ? searches.slice(0, 6) : [];
}
