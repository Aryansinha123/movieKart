"use client";

import { useId, useState } from "react";
import { episodeOverviewPreview } from "@/lib/episode-overview.mjs";

export default function ExpandableSeriesDescription({
  overview,
  limit = 180,
  className = "",
  textClassName = "text-zinc-300 text-sm md:text-base lg:text-lg",
}) {
  const [expanded, setExpanded] = useState(false);
  const descriptionId = useId();
  const { fullText, preview, truncated } = episodeOverviewPreview(overview, limit);

  if (!fullText) return null;

  return (
    <div className={`min-w-0 ${className}`}>
      <p id={descriptionId} className={`${textClassName} leading-relaxed whitespace-pre-line [overflow-wrap:anywhere]`}>
        {expanded || !truncated ? fullText : (
          <>
            <span className="md:hidden">{preview}…</span>
            <span className="hidden md:inline">{fullText}</span>
          </>
        )}
      </p>
      {truncated && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={descriptionId}
          onClick={() => setExpanded(value => !value)}
          className="mt-2 text-xs font-bold text-cyan-400 hover:text-cyan-300 cursor-pointer md:hidden"
        >
          {expanded ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
