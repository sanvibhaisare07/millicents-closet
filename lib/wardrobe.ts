export type ClothingCategory =
  | "Tops"
  | "Bottoms"
  | "Dresses"
  | "Outerwear"
  | "Shoes"
  | "Bags"
  | "Accessories";

export type Occasion =
  | "college"
  | "casual"
  | "formal"
  | "party"
  | "date"
  | "vacation"
  | "festive"
  | "other";

export type ColourFamily = "neutral" | "warm" | "cool" | "unknown";

export interface ClothingColour {
  name: string;
  hex: string;
  proportion: number;
  family: ColourFamily;
}

/** Garment position and size as percentages of the doll image area. */
export interface AvatarPlacement {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export function defaultAvatarPlacement(category: ClothingCategory): AvatarPlacement {
  switch (category) {
    case "Tops": return { x: 36.5, y: 24, width: 27, height: 19 };
    case "Bottoms": return { x: 35, y: 41, width: 30, height: 49 };
    case "Dresses": return { x: 27, y: 23, width: 46, height: 57 };
    case "Outerwear": return { x: 28, y: 22, width: 44, height: 37 };
    case "Shoes": return { x: 28, y: 87, width: 44, height: 10 };
    case "Bags": return { x: 63, y: 42, width: 24, height: 25 };
    case "Accessories": return { x: 34, y: 4, width: 32, height: 18 };
  }
}

export interface WardrobeItem {
  id: string;
  name: string;
  category: ClothingCategory;
  subcategory: string | null;
  mainColour: string | null;
  colours: ClothingColour[];
  pattern: string | null;
  style: string | null;
  material: string | null;
  fit: string | null;
  silhouette: string | null;
  seasons: string[] | null;
  occasions: Occasion[] | null;
  formalityLevel: number | null;
  listingAsset: string;
  avatarAsset: string | null;
  avatarPlacement?: AvatarPlacement;
  available: boolean;
  metadataSource: "visually-inferred" | "user-entered" | "user-upload-unreviewed";
}

export type OutfitSelection = Partial<Record<ClothingCategory, string>>;

/** Seed data comes from the two real, avatar-ready clothing assets in /assets. */
export const starterWardrobe: WardrobeItem[] = [
  {
    id: "lace-trim-black-top",
    name: "Lace-trim black top",
    category: "Tops",
    subcategory: "Camisole",
    mainColour: "Black",
    colours: [
      { name: "Black", hex: "#171719", proportion: 0.9, family: "neutral" },
      { name: "Charcoal lace", hex: "#777478", proportion: 0.1, family: "neutral" },
    ],
    pattern: "Lace trim",
    style: "Casual",
    material: null,
    fit: "Fitted",
    silhouette: "Fitted",
    seasons: ["spring", "summer", "autumn"],
    occasions: ["casual", "college", "date"],
    formalityLevel: 2,
    listingAsset: "/game-assets/black-lace-top.png",
    avatarAsset: "/game-assets/black-lace-top-fitted.png",
    avatarPlacement: defaultAvatarPlacement("Tops"),
    available: true,
    metadataSource: "visually-inferred",
  },
  {
    id: "wide-leg-charcoal-jeans",
    name: "Wide-leg charcoal jeans",
    category: "Bottoms",
    subcategory: "Trousers",
    mainColour: "Charcoal",
    colours: [
      { name: "Charcoal", hex: "#39383b", proportion: 0.75, family: "neutral" },
      { name: "Washed gray", hex: "#777579", proportion: 0.25, family: "neutral" },
    ],
    pattern: "Washed solid",
    style: "Casual",
    material: "Denim (visually inferred)",
    fit: "Relaxed",
    silhouette: "Wide-leg",
    seasons: null,
    occasions: ["casual", "college", "vacation"],
    formalityLevel: 1,
    listingAsset: "/game-assets/black-wide-leg-jeans.png",
    avatarAsset: "/game-assets/black-wide-leg-jeans-fitted.png",
    avatarPlacement: defaultAvatarPlacement("Bottoms"),
    available: true,
    metadataSource: "visually-inferred",
  },
];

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
