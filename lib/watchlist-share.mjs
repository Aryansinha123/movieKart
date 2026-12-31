import { randomBytes } from 'node:crypto';
import { normalizeMovieId } from './movie-batch.mjs';

export function createWatchlistShareToken() {
  return randomBytes(32).toString('hex');
}
export { isWatchlistShareToken } from './watchlist-share-client.mjs';
export function sharedWatchlistPayload(watchlist) {
  return { ids: [...new Set((Array.isArray(watchlist) ? watchlist : []).map(normalizeMovieId).filter(id => id !== null))].reverse() };
}
export const watchlistShareHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
};
