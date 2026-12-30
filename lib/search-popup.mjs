/** Compute an anchored dropdown's usable space without scrolling the page. */
export function searchPopupLayout(anchor, viewport, { allowAbove = false, belowTop = anchor.bottom + 8, gap = 8 } = {}) {
  const bottom = viewport.top + viewport.height;
  const below = Math.max(0, Math.floor(bottom - Math.max(viewport.top, belowTop) - 12));
  const above = Math.max(0, Math.floor(Math.min(bottom, anchor.top - gap) - viewport.top - 12));
  const placement = allowAbove && below < 160 && above > below ? "above" : "below";
  return { placement, maxHeight: placement === "above" ? above : below };
}

/** Block scroll chaining only at the popup's own vertical boundaries. */
export function blocksPopupScroll({ scrollTop, scrollHeight, clientHeight }, deltaY) {
  if (!deltaY) return false;
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  return deltaY < 0 ? scrollTop <= 0 : scrollTop >= maxScroll - 1;
}
