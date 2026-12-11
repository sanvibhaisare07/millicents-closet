export const garmentCategories = ["Tops", "Bottoms", "Dresses", "Outerwear"] as const;
export type GarmentCategory = (typeof garmentCategories)[number];

export interface AvatarLayer {
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface GarmentMetadata {
  originalImage?: string;
  processedImage?: string;
  thumbnail?: string;
  colour?: string;
  style?: string;
  pattern?: string;
  landmarks?: Record<string, { x: number; y: number }>;
  fitting?: AvatarLayer;
}

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory;
  metadata: GarmentMetadata;
}

export interface AvatarAppearance {
  width: number;
  height: number;
  base: AvatarLayer;
  hair?: AvatarLayer;
  foreground?: AvatarLayer;
  shadow?: AvatarLayer;
}

export type SelectedGarmentLayers = Partial<Record<GarmentCategory, string>>;

export interface Outfit {
  layers: SelectedGarmentLayers;
}

export interface SavedOutfit extends Outfit {
  id: string;
  savedAt: string;
}

export function selectGarment(layers: SelectedGarmentLayers, garment: Garment): SelectedGarmentLayers {
  const next = { ...layers, [garment.category]: garment.id };
  if (garment.category === "Dresses") {
    delete next.Tops;
    delete next.Bottoms;
  } else if (garment.category === "Tops" || garment.category === "Bottoms") {
    delete next.Dresses;
  }
  return next;
}

export function removeGarment(layers: SelectedGarmentLayers, category: GarmentCategory) {
  const next = { ...layers };
  delete next[category];
  return next;
}

export function filterGarments(garments: Garment[], category: GarmentCategory | "All", query: string) {
  const term = query.trim().toLowerCase();
  return garments.filter((garment) =>
    (category === "All" || garment.category === category) &&
    [garment.name, garment.metadata.colour, garment.metadata.style, garment.metadata.pattern]
      .some((value) => value?.toLowerCase().includes(term)),
  );
}
