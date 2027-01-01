// These surfaces are account-specific or intentionally shared by token, not
// search results. Do not use these patterns as authentication checks.
export const PRIVATE_SEO_PATHS = [
  "/api", "/auth", "/settings", "/favorites", "/watchlist", "/watched",
  "/feed", "/profile", "/login", "/register", "/search", "/admin", "/dashboard",
  "/collection/share", "/collection/view", "/collections/my",
];

export function isPrivateSeoPath(pathname) {
  return PRIVATE_SEO_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}
