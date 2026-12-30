"use client";

import { useLayoutEffect } from "react";

let openPopups = 0;

// Size the popup to the visible viewport, including the mobile keyboard,
// and hold the page scroll lock until every search popup has closed.
export default function useSearchPopup(open, panelRef, anchorRef, setOpen) {
  useLayoutEffect(() => {
    if (!open || !panelRef.current) return;
    const panel = panelRef.current;
    const viewport = window.visualViewport;
    const visibleBottom = () => viewport
      ? viewport.offsetTop + viewport.height
      : window.innerHeight;

    const fitPanel = () => {
      const available = Math.max(0, Math.floor(visibleBottom() - panel.getBoundingClientRect().top - 12));
      panel.style.setProperty("--search-popup-available-height", `${available}px`);
    };

    // When the home search sits near the bottom, give its dropdown room before
    // locking scrolling. The navbar search is already at the top of the page.
    if (visibleBottom() - panel.getBoundingClientRect().top < 160) {
      anchorRef.current?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    openPopups++;
    document.documentElement.classList.add("movie-search-open");
    fitPanel();
    const frame = requestAnimationFrame(fitPanel);
    window.addEventListener("resize", fitPanel);
    viewport?.addEventListener("resize", fitPanel);
    viewport?.addEventListener("scroll", fitPanel);

    function closeOnEscape(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", fitPanel);
      viewport?.removeEventListener("resize", fitPanel);
      viewport?.removeEventListener("scroll", fitPanel);
      document.removeEventListener("keydown", closeOnEscape);
      openPopups--;
      if (!openPopups) document.documentElement.classList.remove("movie-search-open");
    };
  }, [open, panelRef, anchorRef, setOpen]);
}
