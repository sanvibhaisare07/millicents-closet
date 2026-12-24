export const garmentCategories = ["Tops", "Bottoms", "Dresses", "Outerwear"] as const;
export type GarmentCategory = (typeof garmentCategories)[number];

export interface AvatarLayer {
  src: string;
  fitting?: unknown;
  underlayerClip?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function structure(result: unknown) {
  if (!result || typeof result !== "object" || !("structure" in result)) return;
  if (result.structure && typeof result.structure === "object") return result.structure as Record<string, unknown>;
}

// The waist decision belongs to the combination. Never bake it into either PNG.
export function waistOverlap(top: unknown, bottom: unknown, tuck: "auto" | "tucked" | "untucked" = "auto") {
  const shirt = structure(top);
  const pants = structure(bottom);
  const waist = pants?.targetWaistY;
  if (!shirt || typeof waist !== "number" || !Number.isFinite(waist) || tuck === "untucked") {
    return { waistbandInFront: false };
  }
  if (tuck === "tucked") return { waistbandInFront: true, hideTorsoBelow: waist + 30 };
  const short = ["micro-cropped", "cropped", "waist-length"].includes(String(shirt.targetRange));
  return { waistbandInFront: short && pants?.waistRise === "high" &&
    typeof shirt.targetHemY === "number" && shirt.targetHemY >= waist - 12 };
}

export interface GarmentMetadata {
  originalImage?: string;
  processedImage?: string;
  thumbnail?: string;
  segmentationMask?: string;
  subcategory?: string;
  colour?: string;
  secondaryColours?: string[];
  style?: string;
  pattern?: string;
  fabric?: string;
  neckline?: string;
  sleeveLength?: string;
  garmentLength?: string;
  silhouette?: string;
  fit?: string;
  styleTags?: string[];
  occasionTags?: string[];
  landmarks?: Record<string, { x: number; y: number }>;
  fitting?: AvatarLayer;
}

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory | null;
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
  if (!garment.category) return layers;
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

export function filterGarments<T extends Garment>(garments: T[], category: GarmentCategory | "All", query: string) {
  const term = query.trim().toLowerCase();
  return garments.filter(({ name, category: slot, metadata }) => {
    if (category !== "All" && slot !== category) return false;
    return [
      name, slot, metadata.subcategory, metadata.colour, metadata.pattern, metadata.fabric,
      metadata.neckline, metadata.sleeveLength, metadata.garmentLength, metadata.silhouette,
      metadata.fit, metadata.style, ...(metadata.secondaryColours ?? []),
      ...(metadata.styleTags ?? []), ...(metadata.occasionTags ?? []),
    ].some((value) => value?.toLowerCase().includes(term));
  });
}

export function availableLayers(layers: SelectedGarmentLayers, garments: ReadonlyMap<string, Garment>) {
  let result: SelectedGarmentLayers = {};
  for (const category of garmentCategories) {
    const id = layers[category];
    const garment = id ? garments.get(id) : undefined;
    if (garment?.category === category) result = selectGarment(result, garment);
  }
  return result;
}
