"use client";

import Link from "next/link";
import GarmentCard from "./GarmentCard";
import useSavedOutfits from "./useSavedOutfits";
import { useWardrobe } from "./WardrobeProvider";
import { studioGarments } from "@/lib/studio/fixtures";
import { availableLayers, garmentCategories, type Garment, type SavedOutfit } from "@/lib/studio/outfits";

function SavedOutfitCard({ outfit, index, wardrobe }: {
  outfit: SavedOutfit;
  index: number;
  wardrobe: ReadonlyMap<string, Garment> | null;
}) {
  const samples = Object.values(outfit.layers).some((id) => studioGarments.has(id));
  const source = samples ? studioGarments : wardrobe;
  const pieces = source ? availableLayers(outfit.layers, source) : {};
  const available = garmentCategories.flatMap((category) => {
    const id = pieces[category];
    const garment = id && source?.get(id);
    return garment ? [garment] : [];
  });
  const missing = Object.keys(outfit.layers).length - available.length;

  return (
    <article className="fashion-panel">
      <h2>Outfit {index}</h2>
      <time dateTime={outfit.savedAt}>{new Date(outfit.savedAt).toLocaleDateString()}</time>
      {samples && <p>Sample outfit</p>}
      {source && missing > 0 && (
        <p>{available.length ? "Some garments are no longer available in their saved categories."
          : "The garments in this outfit are no longer available."}</p>
      )}
      {available.length > 0 && <>
        <ul className="fashion-grid">
          {available.map((garment) => <li key={garment.id}><GarmentCard garment={garment} /></li>)}
        </ul>
        <Link className="fashion-button" href={"/studio?outfit=" + encodeURIComponent(outfit.id)}>Restore in Studio</Link>
      </>}
    </article>
  );
}

export default function Lookbook() {
  const outfits = useSavedOutfits();
  const { garments, error, refresh } = useWardrobe();
  const wardrobe = garments ? new Map(garments.map((garment) => [garment.id, garment])) : null;
  return (
    <div className="fashion-page">
      <h1>Lookbook</h1>
      {outfits.length > 0 && error && (
        <div>
          <p role="alert">{error}</p>
          <button type="button" className="fashion-button" onClick={() => void refresh()}>Retry</button>
        </div>
      )}
      {outfits.length > 0 && !wardrobe && !error && <p role="status">Loading wardrobe…</p>}
      {outfits.length ? outfits.map((outfit, index) => (
        <SavedOutfitCard key={outfit.id} outfit={outfit} index={outfits.length - index} wardrobe={wardrobe} />
      )) : (
        <section className="fashion-panel">
          <h2>No saved outfits yet</h2>
          <p>Save a look in Studio to find it here again.</p>
          <Link className="fashion-button primary" href="/studio">Open Studio</Link>
        </section>
      )}
    </div>
  );
}
