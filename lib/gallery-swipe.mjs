// A swipe changes slides only after a deliberate horizontal displacement.
export function isVerticalMotion(dx, dy) {
  return Math.abs(dy) >= 12 && Math.abs(dy) > Math.abs(dx) * 1.2;
}

export function gallerySwipeDirection(dx, dy, verticalLocked = false) {
  if (verticalLocked || Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.4) return null;
  return dx < 0 ? "next" : "previous";
}
