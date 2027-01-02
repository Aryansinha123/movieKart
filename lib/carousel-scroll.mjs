export function carouselScrollTarget({ scrollLeft, clientWidth, scrollWidth }, direction) {
  const maxScroll = Math.max(0, scrollWidth - clientWidth);
  if (!maxScroll) return null;
  const target = direction === "left"
    ? (scrollLeft <= 10 ? maxScroll : scrollLeft - clientWidth)
    : (scrollLeft >= maxScroll - 10 ? 0 : scrollLeft + clientWidth);
  return Math.max(0, Math.min(maxScroll, target));
}