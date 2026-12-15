export type ClothingCategory = "Tops" | "Bottoms" | "Dresses" | "Outerwear" | "Shoes" | "Bags" | "Accessories";
export type Occasion = "college" | "casual" | "formal" | "party" | "date" | "vacation" | "festive" | "other";
export type ColourFamily = "neutral" | "warm" | "cool" | "unknown";
export interface ClothingColour { name: string; hex: string; proportion: number; family: ColourFamily; }
export interface WardrobeItem {
  id: string; name: string; category: ClothingCategory; subcategory: string | null;
  mainColour: string | null; colours: ClothingColour[]; pattern: string | null; style: string | null;
  material: string | null; fit: string | null; silhouette: string | null; seasons: string[] | null;
  occasions: Occasion[] | null; formalityLevel: number | null; listingAsset: string;
  available: boolean; metadataSource: "visually-inferred" | "user-entered" | "user-upload-unreviewed";
}
export type OutfitSelection = Partial<Record<ClothingCategory, string>>;
export function getMissingMetadata(item: WardrobeItem): string[] {
  const missing: string[] = [];
  if (!item.subcategory) missing.push("subcategory");
  if (!item.mainColour || item.colours.length === 0) missing.push("colour details");
  if (!item.pattern) missing.push("pattern");
  if (!item.style) missing.push("style");
  if (!item.material) missing.push("material");
  if (!item.fit || !item.silhouette) missing.push("fit or silhouette");
  if (!item.seasons) missing.push("season suitability");
  if (!item.occasions) missing.push("occasion suitability");
  if (item.formalityLevel === null) missing.push("formality");
  return missing;
}
