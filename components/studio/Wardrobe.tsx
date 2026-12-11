"use client";

import { useState } from "react";
import GarmentCard from "./GarmentCard";
import GarmentFilters, { type GarmentFilter } from "./GarmentFilters";
import { studioFixtures } from "@/lib/studio/fixtures";
import { filterGarments, type Garment } from "@/lib/studio/outfits";

export default function Wardrobe({ garments }: { garments: Garment[] }) {
  const [filter, setFilter] = useState<GarmentFilter>("All");
  const [query, setQuery] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const showingSamples = garments.length === 0;
  const matches = filterGarments(showingSamples ? studioFixtures : garments, filter, query);

  return (
    <div className="fashion-page">
      <h1>Wardrobe</h1>
      <div className="fashion-actions">
        <button className="fashion-button primary" type="button" aria-expanded={showUpload}
          onClick={() => setShowUpload(!showUpload)}>Upload Clothes</button>
      </div>
      {showUpload && <p role="status">Clothing uploads are coming in the next update.</p>}
      {showingSamples && <p>Your wardrobe is empty.</p>}
      <section className="fashion-panel">
        <h2>{showingSamples ? "Sample garments" : "Your garments"}</h2>
        <GarmentFilters wardrobe filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} />
        {matches.length > 0 ? (
          <ul className="fashion-grid">
            {matches.map((garment) => <li key={garment.id}><GarmentCard garment={garment} /></li>)}
          </ul>
        ) : <p>{query.trim() ? "No garments match your search." : "No garments in this category."}</p>}
      </section>
    </div>
  );
}
