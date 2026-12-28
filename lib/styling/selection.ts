import { garmentCategories } from "../studio/outfits.ts";
import type { StyleGarment } from "./garment.ts";

// Reject a conflicting selection instead of silently replacing a layer as the UI does.
export function orderedSelection<T extends Pick<StyleGarment, "id"|"category"|"subtype">>(items: readonly T[]) {
  const layers = [...items].sort((a,b)=>garmentCategories.indexOf(a.category)-garmentCategories.indexOf(b.category));
  const dress = layers.find(g=>g.category === "Dresses");
  const hasTop = layers.some(g=>g.category === "Tops");
  const hasBottom = layers.some(g=>g.category === "Bottoms");
  if (!items.length || layers.some(g=>!g.id || !garmentCategories.includes(g.category)) ||
      new Set(layers.map(g=>g.category)).size !== layers.length ||
      new Set(layers.map(g=>g.id)).size !== layers.length ||
      (dress && (hasBottom || (hasTop && !/^(overalls|dungarees)$/i.test(dress.subtype ?? ""))))) {
    throw new RangeError("Use distinct Studio layers with a one-piece or separates.");
  }
  return layers;
}
