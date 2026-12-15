"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import Advice from "./Advice";
import GarmentCard from "./GarmentCard";
import GarmentFilters, { type GarmentFilter } from "./GarmentFilters";
import Stage from "./Stage";
import useSavedOutfits from "./useSavedOutfits";
import { useWardrobe } from "./WardrobeProvider";
import { studioFixtures, studioGarments } from "@/lib/studio/fixtures";
import { availableLayers, filterGarments, garmentCategories, removeGarment, selectGarment, type SelectedGarmentLayers } from "@/lib/studio/outfits";
import { saveOutfit } from "@/lib/studio/storage";

export default function Studio() {
  const restoreId = useSearchParams().get("outfit");
  const saved = useSavedOutfits();
  const restored = saved.find((outfit) => outfit.id === restoreId);

  return <DressingRoom key={restored?.id ?? "new"} initialLayers={restored?.layers ?? {}} />;
}

function DressingRoom({ initialLayers }: { initialLayers: SelectedGarmentLayers }) {
  const [selection, setLayers] = useState(initialLayers);
  const [samples, setSamples] = useState(() => Object.values(initialLayers).some((id) => studioGarments.has(id)));
  const [category, setCategory] = useState<GarmentFilter>("All");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const { garments: wardrobe, error, refresh } = useWardrobe();
  const source = samples ? studioFixtures : (wardrobe ?? []).filter((garment) => garment.category !== null);
  const byId = samples ? studioGarments : new Map(source.map((garment) => [garment.id, garment]));
  const layers = availableLayers(selection, byId);
  const garments = filterGarments(source, category, query);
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
      <Stage layers={layers} onReset={() => { setLayers({}); setStatus(""); }}
        resolveFitting={(id) => byId.get(id)?.metadata.fitting} />
      <section className="fashion-dressing" aria-labelledby="look-title">
        <h1 id="look-title">Create a Look</h1>
        <div className="fashion-actions">
          <button type="button" className="fashion-button primary"
            onClick={() => { setLayers((current) => removeGarment(current, "Dresses")); setCategory("Tops"); setStatus(""); }}>
            Dress in Separates
          </button>
          <Advice />
          <button type="button" className="fashion-button" onClick={() => {
            setSamples(!samples);
            setLayers({});
            setCategory("All");
            setQuery("");
            setStatus("");
          }}>{samples ? "Back to Wardrobe" : "Use Sample Garments"}</button>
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
        {!samples && error && (
          <div>
            <p role="alert">{error}</p>
            <button type="button" className="fashion-button" onClick={() => void refresh()}>Retry</button>
          </div>
        )}
        <div className="fashion-scroll" tabIndex={0} role="region" aria-label={samples ? "Sample garments" : "Your garments"}>
          {garments.length ? (
            <ul className="fashion-grid">
              {garments.map((garment) => (
                <li key={garment.id}>
                  <GarmentCard garment={garment} selected={!!garment.category && layers[garment.category] === garment.id}
                    onSelect={() => { setLayers(selectGarment(layers, garment)); setStatus(""); }} />
                </li>
              ))}
            </ul>
          ) : samples || wardrobe ? (
            <p>{!source.length ? "Upload clothes in Wardrobe to use them here." :
              query.trim() ? "No garments match your search." : "No garments in this category."}</p>
          ) : !error && <p role="status">Loading wardrobe…</p>}
        </div>
        <p className="fashion-fixture-note">
          {samples ? "Development samples are for outfit planning." : "Select garments to plan your outfit."} The avatar previews fitted layers when available.
        </p>
        {(samples || wardrobe) && Object.keys(selection).length !== selected.length &&
          <p role="status">Some pieces are no longer available in their saved categories.</p>}
        {selected.length > 0 && (
          <ul className="fashion-selected" aria-label="Selected garments">
            {selected.map((slot) => <li key={slot}>{byId.get(layers[slot] ?? "")?.name}</li>)}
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
