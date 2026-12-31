export function isWatchlistShareToken(token) {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}
