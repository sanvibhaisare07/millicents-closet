"use client";

import Link from "next/link";
import GarmentCard from "./GarmentCard";
import useSavedOutfits from "./useSavedOutfits";
import { studioGarments } from "@/lib/studio/fixtures";
import { garmentCategories, type SavedOutfit } from "@/lib/studio/outfits";

function SavedOutfitCard({ outfit, index }: { outfit: SavedOutfit; index: number }) {
  return (
    <article className="fashion-panel">
      <h2>Outfit {index}</h2>
      <time dateTime={outfit.savedAt}>{new Date(outfit.savedAt).toLocaleDateString()}</time>
      <ul className="fashion-grid">
        {garmentCategories.map((category) => {
          const id = outfit.layers[category];
          const garment = id ? studioGarments.get(id) : undefined;
          return garment && <li key={garment.id}><GarmentCard garment={garment} /></li>;
        })}
      </ul>
      <Link className="fashion-button" href={"/studio?outfit=" + encodeURIComponent(outfit.id)}>Restore in Studio</Link>
    </article>
  );
}

export default function Lookbook() {
  const outfits = useSavedOutfits();
  return (
    <div className="fashion-page">
      <h1>Lookbook</h1>
      {outfits.length ? outfits.map((outfit, index) => (
        <SavedOutfitCard key={outfit.id} outfit={outfit} index={outfits.length - index} />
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
