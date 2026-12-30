"use client";

import { useLayoutEffect } from "react";
import { blocksPopupScroll, searchPopupLayout } from "@/lib/search-popup.mjs";

// Observe the visible viewport, but never change document overflow or scroll
// position. Normal page gestures remain independent from popup gestures.
// The inline home popup may open upward when the mobile keyboard leaves
// insufficient room below it; the navbar popup stays below the navbar.
export default function useSearchPopup(open, panelRef, anchorRef, setOpen, allowAbove = false) {
  useLayoutEffect(() => {
    if (!open || !panelRef.current || !anchorRef.current) return;
    const panel = panelRef.current;
    const anchor = anchorRef.current;
    const viewport = window.visualViewport;

    const fitPanel = () => {
      const rect = anchor.getBoundingClientRect();
      const visible = { top: viewport?.offsetTop ?? 0, height: viewport?.height ?? window.innerHeight };
      // Navbar can have fixed/absolute placement, so use its actual top.
      const { placement, maxHeight } = searchPopupLayout(rect, visible, {
        allowAbove,
        belowTop: allowAbove ? rect.bottom + 8 : panel.getBoundingClientRect().top,
      });
      panel.dataset.searchPlacement = placement;
      panel.style.setProperty("--search-popup-available-height", `${maxHeight}px`);
    };

    function containWheel(e) {
      if (e.cancelable && !e.ctrlKey && blocksPopupScroll(panel, e.deltaY)) e.preventDefault();
    }
    let touch = null;
    function trackTouch(e) {
      touch = e.touches.length === 1
        ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
        : null;
    }
    function containTouch(e) {
      if (!touch || e.touches.length !== 1) {
        touch = null;
        return;
      }
      const next = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      const deltaY = touch.y - next.y;
      const deltaX = touch.x - next.x;
      touch = next;
      if (e.cancelable && Math.abs(deltaY) > Math.abs(deltaX) && blocksPopupScroll(panel, deltaY)) {
        e.preventDefault();
      }
    }
    function resetTouch() { touch = null; }

    fitPanel();
    const frame = requestAnimationFrame(fitPanel);
    window.addEventListener("resize", fitPanel);
    window.addEventListener("scroll", fitPanel, { passive: true });
    viewport?.addEventListener("resize", fitPanel);
    viewport?.addEventListener("scroll", fitPanel);
    panel.addEventListener("wheel", containWheel, { passive: false });
    panel.addEventListener("touchstart", trackTouch, { passive: true });
    panel.addEventListener("touchmove", containTouch, { passive: false });
    panel.addEventListener("touchend", resetTouch);
    panel.addEventListener("touchcancel", resetTouch);

    function closeOnEscape(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", fitPanel);
      window.removeEventListener("scroll", fitPanel);
      viewport?.removeEventListener("resize", fitPanel);
      viewport?.removeEventListener("scroll", fitPanel);
      panel.removeEventListener("wheel", containWheel);
      panel.removeEventListener("touchstart", trackTouch);
      panel.removeEventListener("touchmove", containTouch);
      panel.removeEventListener("touchend", resetTouch);
      panel.removeEventListener("touchcancel", resetTouch);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open, panelRef, anchorRef, setOpen, allowAbove]);
}
