"use client";

import ExpandableSeriesDescription from "./ExpandableSeriesDescription";

export default function ExpandableOverview({ overview }) {
  return <ExpandableSeriesDescription overview={overview} className="mt-4 max-w-2xl" />;
}
