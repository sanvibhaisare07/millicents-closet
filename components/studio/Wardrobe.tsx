"use client";

import { useState } from "react";
import GarmentCard from "./GarmentCard";
import GarmentDetails from "./GarmentDetails";
import GarmentFilters, { type GarmentFilter } from "./GarmentFilters";
import UploadClothes from "./UploadClothes";
import { useWardrobe } from "./WardrobeProvider";
import { filterGarments } from "@/lib/studio/outfits";
import { processingLabel } from "@/lib/studio/wardrobe-contract";

export default function Wardrobe() {
  const [filter, setFilter] = useState<GarmentFilter>("All");
  const [query, setQuery] = useState("");
  const [showUpload, setShowUpload] = useState(false);
  const [detailsId, setDetailsId] = useState<string>();
  const [status, setStatus] = useState("");
  const { garments, error, refresh, applyChange } = useWardrobe();
  const matches = filterGarments(garments ?? [], filter, query);
  const selected = garments?.find(({ id }) => id === detailsId);

  return (
    <div className="fashion-page">
      <h1>Wardrobe</h1>
      <div className="fashion-actions">
        <button className="fashion-button primary" type="button" aria-haspopup="dialog"
          onClick={() => { setStatus(""); setShowUpload(true); }}>Upload Clothes</button>
      </div>
      <p role="status">{status}</p>
      <section className="fashion-panel">
        <h2>Your garments</h2>
        <GarmentFilters wardrobe filter={filter} onFilter={setFilter} query={query} onQuery={setQuery} />
        {error && (
          <div>
            <p role="alert">{error}</p>
            <button className="fashion-button" type="button" onClick={() => void refresh()}>Retry</button>
          </div>
        )}
        {!garments && !error && <p role="status">Loading wardrobe…</p>}
        {garments && (matches.length ? (
          <ul className="fashion-grid">
            {matches.map((garment) => (
              <li key={garment.id}><GarmentCard garment={garment} onOpen={() => setDetailsId(garment.id)}
                status={garment.processingStatus === "completed" ? undefined : processingLabel(garment)} /></li>
            ))}
          </ul>
        ) : <p>{!garments.length ? "Your wardrobe is empty. Upload photos of your clothes to get started."
          : query.trim() ? "No garments match your search." : "No garments in this category."}</p>)}
      </section>
      {showUpload && <UploadClothes onClose={() => setShowUpload(false)} onSaved={(added, failed) => {
        applyChange({ upsert: added });
        setFilter("All");
        setQuery("");
        setStatus(added.length + (added.length === 1 ? " garment added." : " garments added.") +
          (failed ? " " + failed + " couldn’t be saved." : ""));
      }} />}
      {selected && <GarmentDetails key={selected.id} garment={selected} onClose={() => setDetailsId(undefined)}
        onSaved={(garment) => {
          applyChange({ upsert: [garment] });
          setDetailsId(undefined);
          setStatus("Changes saved.");
        }}
        onDeleted={(id) => {
          applyChange({ remove: id });
          setDetailsId(undefined);
          setStatus("Garment deleted.");
        }}
        onQueued={(garment) => {
          applyChange({ upsert: [garment] });
          setStatus("Garment queued for local processing.");
        }} />}
    </div>
  );
}
