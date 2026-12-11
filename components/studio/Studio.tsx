"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Advice from "./Advice";
import GarmentCard from "./GarmentCard";
import GarmentFilters, { type GarmentFilter } from "./GarmentFilters";
import Stage from "./Stage";
import useSavedOutfits from "./useSavedOutfits";
import { studioFixtures, studioGarments } from "@/lib/studio/fixtures";
import { filterGarments, garmentCategories, removeGarment, selectGarment, type SelectedGarmentLayers } from "@/lib/studio/outfits";
import { saveOutfit } from "@/lib/studio/storage";

export default function Studio() {
  const restoreId = useSearchParams().get("outfit");
  const saved = useSavedOutfits();
  const restored = saved.find((outfit) => outfit.id === restoreId);

  return <DressingRoom key={restored?.id ?? "new"} initialLayers={restored?.layers ?? {}} />;
}

function DressingRoom({ initialLayers }: { initialLayers: SelectedGarmentLayers }) {
  const [layers, setLayers] = useState(() => garmentCategories.reduce<SelectedGarmentLayers>((current, category) => {
    const id = initialLayers[category];
    const garment = id ? studioGarments.get(id) : undefined;
    return garment?.category === category ? selectGarment(current, garment) : current;
  }, {}));
  const [category, setCategory] = useState<GarmentFilter>("All");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const garments = filterGarments(studioFixtures, category, query);
  const selected = garmentCategories.filter((slot) => layers[slot]);
  const removable = category === "All" ? selected : selected.filter((slot) => slot === category);

  function persist() {
    try {
      saveOutfit({ id: crypto.randomUUID(), savedAt: new Date().toISOString(), layers });
      setStatus("Outfit saved to Lookbook.");
    } catch {
      setStatus("This browser couldn’t save the outfit.");
    }
  }

  return (
    <div className="fashion-page fashion-studio">
      <Stage layers={layers} onReset={() => { setLayers({}); setStatus(""); }} />
      <section className="fashion-dressing" aria-labelledby="look-title">
        <h1 id="look-title">Create a Look</h1>
        <div className="fashion-actions">
          <button type="button" className="fashion-button primary"
            onClick={() => { setLayers((current) => removeGarment(current, "Dresses")); setCategory("Tops"); setStatus(""); }}>
            Dress in Separates
          </button>
          <Advice />
        </div>
        <GarmentFilters filter={category} onFilter={setCategory} query={query} onQuery={setQuery} />
        {removable.length > 0 && (
          <div className="fashion-actions" role="group" aria-label="Remove garments">
            {removable.map((slot) => (
              <button type="button" className="fashion-button fashion-none" key={slot}
                aria-label={"Remove " + slot} onClick={() => { setLayers((current) => removeGarment(current, slot)); setStatus(""); }}>
                {category === "All" ? slot + " · None" : "None"}
              </button>
            ))}
          </div>
        )}
        <div className="fashion-scroll" tabIndex={0} role="region" aria-label="Sample garments">
          {garments.length ? (
            <ul className="fashion-grid">
              {garments.map((garment) => (
                <li key={garment.id}>
                  <GarmentCard garment={garment} selected={layers[garment.category] === garment.id}
                    onSelect={() => { setLayers((current) => selectGarment(current, garment)); setStatus(""); }} />
                </li>
              ))}
            </ul>
          ) : <p>{query.trim() ? "No sample garments match your search." : "No sample garments in this category."}</p>}
        </div>
        <p className="fashion-fixture-note">Sample garments are available for outfit planning. The avatar stays in its base look.</p>
        {selected.length > 0 && (
          <ul className="fashion-selected" aria-label="Selected garments">
            {selected.map((slot) => <li key={slot}>{studioGarments.get(layers[slot] ?? "")?.name}</li>)}
          </ul>
        )}
        <div className="fashion-actions">
          <button type="button" className="fashion-button fashion-save" disabled={selected.length === 0} onClick={persist}>
            Save Outfit <span aria-hidden="true">♡</span>
          </button>
          <span role="status">{status}</span>
        </div>
      </section>
    </div>
  );
}
