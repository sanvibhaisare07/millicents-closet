"use client";

import { garmentCategories, type GarmentCategory } from "@/lib/studio/outfits";
import type { ReactNode } from "react";

export type GarmentFilter = GarmentCategory | "All";

export default function GarmentFilters({ filter, onFilter, query, onQuery, wardrobe, categoryAction, searchIcon, searchAction }: {
  filter: GarmentFilter;
  onFilter: (value: GarmentFilter) => void;
  query: string;
  onQuery: (value: string) => void;
  wardrobe?: boolean;
  categoryAction?: ReactNode;
  searchIcon?: ReactNode;
  searchAction?: ReactNode;
}) {
  return (
    <>
      <div className="fashion-actions fashion-filters" role="group" aria-label="Garment categories">
        {(["All", ...garmentCategories] as const).map((category) => (
          <button className="fashion-button" key={category} type="button"
            aria-pressed={category === filter} onClick={() => onFilter(category)}>
            {wardrobe && category === "Dresses" ? "Dresses / One-piece" : category}
          </button>
        ))}
        {categoryAction}
      </div>
      <div className={searchAction ? "studio-search-row" : undefined}>
        <label className="fashion-search">
          <span className="sr-only">Search wardrobe</span>
          {searchIcon}
          <input type="search" placeholder="Search your wardrobe…" value={query}
            onChange={(event) => onQuery(event.target.value)} />
        </label>
        {searchAction}
      </div>
    </>
  );
}
