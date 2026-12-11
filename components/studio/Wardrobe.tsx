"use client";

import { useState } from "react";
import GarmentCard from "./GarmentCard";
import GarmentFilters, { type GarmentFilter } from "./GarmentFilters";
import { filterGarments, type Garment } from "@/lib/studio/outfits";

export default function Wardrobe({ garments }: { garments: Garment[] }) {
  const [filter, setFilter] = useState<GarmentFilter>("All");
  const [query, setQuery] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const matches = filterGarments(garments, filter, query);

  return (
    <div className="fashion-page">
      <h1>Wardrobe</h1>
      <div className="fashion-actions">
        <button className="fashion-button primary" type="button" aria-expanded={showUpload}
          onClick={() => setShowUpload(!showUpload)}>Upload Clothes</button>
      </div>
      {showUpload && <p role="status">Clothing uploads are coming in the next update.</p>}
      <section className="fashion-panel">
        <GarmentFilters wardrobe filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} />
        {matches.length > 0 ? (
          <ul className="fashion-grid">
            {matches.map((garment) => <li key={garment.id}><GarmentCard garment={garment} /></li>)}
          </ul>
        ) : <p>{garments.length ? "No garments match your search." : "Your wardrobe is empty. Try the sample garments in Studio."}</p>}
      </section>
    </div>
  );
}
