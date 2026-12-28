import type { GarmentIntelligence } from "./garment-intelligence.ts";
import { garmentCategories, type Garment, type GarmentCategory } from "./outfits.ts";

export const maxUploadFiles = 20;
export const maxImageBytes = 10 * 1024 * 1024;
export const maxImageDimension = 8192;
export const maxImagePixels = 24_000_000;
export const imageTypes = ["image/jpeg", "image/png", "image/webp"];

export const textFields = {
  subcategory: "Subcategory",
  colour: "Primary colour",
  pattern: "Pattern",
  fabric: "Fabric",
  neckline: "Neckline",
  sleeveLength: "Sleeve length",
  sleeveType: "Sleeve construction",
  waistRise: "Waist rise (high, mid or low)",
  garmentLength: "Garment length",
  silhouette: "Silhouette",
  fit: "Fit",
} as const;

export const tagFields = {
  secondaryColours: "Secondary colours",
  styleTags: "Style tags",
  occasionTags: "Occasion tags",
} as const;

export type TextField = keyof typeof textFields;
export type TagField = keyof typeof tagFields;
export type GarmentInput = { name: string; category: GarmentCategory | null } &
  Partial<Record<TextField, string> & Record<TagField, string[]>>;

export interface WardrobeGarment extends Garment {
  metadata: Garment["metadata"] & { originalImage: string };
  processingStatus: "pending" | "processing" | "completed" | "needs_review" | "failed";
  queued: boolean;
  intelligence: GarmentIntelligence;
  analysis?: GarmentAnalysis;
  previousAnalysis?: GarmentAnalysis & { generatedName?: string; processedAt?: string };
  generatedName?: string;
  processingError?: string;
  processedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GarmentAnalysis {
  prediction?: {
    category: GarmentCategory | null;
    subcategory: string | null;
    reviewReason: string | null;
    containsWearer?: boolean;
    product?: {
      category: GarmentCategory;
      subcategory: string;
      categoryGap: number;
      subtypeGap: number;
      features?: Record<string, { value: string; margin: number }>;
    };
    categorySource?: "model" | "geometry" | "combined";
    subtypeSource?: "model" | "geometry" | "combined";
    reviewCode?: "category" | "foreground" | "unsupported" | "multiple" | "crop";
    scores: { label: string; similarity: number }[];
  };
  palette?: { name: string; family?: string; hex: string; lab?: [number, number, number]; proportion: number }[];
  attributes?: Record<string, { value: string; kind: "observable" | "inferred"; similarity?: number; source?: "model" | "geometry" | "image" }>;
  models?: Record<string, string>;
}

export function processingLabel(garment: WardrobeGarment) {
  switch (garment.processingStatus) {
    case "pending": return garment.queued ? "Queued" : "Ready to process";
    case "processing": return "Processing";
    case "needs_review": return "Needs review";
    case "failed": return "Processing failed";
    case "completed": return "Processed";
  }
}

export type UploadResult =
  | { index: number; garment: WardrobeGarment }
  | { index: number; error: string; status: number };

export class WardrobeError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function isGarmentCategory(value: unknown): value is GarmentCategory {
  return garmentCategories.some((category) => category === value);
}

export function parseGarmentInput(value: unknown, previous?: GarmentInput): GarmentInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new WardrobeError("Provide a garment name, category, and any known details.");
  }
  const input = value as Record<string, unknown>;
  const validFields = ["name", "category", ...Object.keys(textFields), ...Object.keys(tagFields)];
  if (Object.keys(input).some((key) => !validFields.includes(key))) {
    throw new WardrobeError("An unsupported garment field was provided.");
  }
  const name = Object.hasOwn(input, "name") ? input.name : previous?.name;
  const category = Object.hasOwn(input, "category") ? input.category : previous?.category ?? null;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 120) {
    throw new WardrobeError("Enter a garment name of 1–120 characters.");
  }
  if (category !== null && !isGarmentCategory(category)) throw new WardrobeError("Choose a supported garment category.");

  const result: GarmentInput = { ...previous, name: name.trim(), category };
  for (const field of Object.keys(textFields) as TextField[]) {
    if (!Object.hasOwn(input, field)) continue;
    const fieldValue = input[field];
    if (fieldValue === null || (typeof fieldValue === "string" && !fieldValue.trim())) {
      delete result[field];
    } else if (typeof fieldValue === "string" && fieldValue.trim().length <= 120) {
      result[field] = fieldValue.trim();
    } else {
      throw new WardrobeError(textFields[field] + " must be at most 120 characters.");
    }
  }
  for (const field of Object.keys(tagFields) as TagField[]) {
    if (!Object.hasOwn(input, field)) continue;
    const fieldValue = input[field];
    if (fieldValue === null) {
      delete result[field];
      continue;
    }
    if (!Array.isArray(fieldValue) || fieldValue.length > 20 ||
      fieldValue.some((tag) => typeof tag !== "string" || tag.trim().length > 48)) {
      throw new WardrobeError(tagFields[field] + " must contain at most 20 entries of up to 48 characters.");
    }
    const tags = [...new Set(fieldValue.map((tag: string) => tag.trim()).filter(Boolean))];
    if (tags.length) result[field] = tags;
    else delete result[field];
  }
  return result;
}
