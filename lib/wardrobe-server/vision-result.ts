import { isGarmentCategory, WardrobeError, type GarmentAnalysis } from "../studio/wardrobe-contract.ts";

type VisionResult = {
  name: string;
  prediction: NonNullable<GarmentAnalysis["prediction"]>;
  palette: NonNullable<GarmentAnalysis["palette"]>;
  attributes: NonNullable<GarmentAnalysis["attributes"]>;
  models: NonNullable<GarmentAnalysis["models"]>;
};

const attributeKeys = new Set([
  "pattern", "print", "trim", "neckline", "sleeveType", "sleeveLength", "strapType", "garmentLength", "silhouette", "fit",
  "style", "occasion", "season", "outerwearType", "outerwearClosure",
  "shoulderConstruction", "torsoConstruction", "observedNeckline", "observedSleeve",
  "waistRise", "texture", "materialAppearance", "closure", "construction", "formality", "warmth",
]);

function invalid(): never {
  throw new WardrobeError("The vision service returned invalid garment metadata.", 422);
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return invalid();
  return value as Record<string, unknown>;
}

function choice<T extends string>(value: unknown, options: readonly T[]): T {
  if (typeof value !== "string" || !options.includes(value as T)) return invalid();
  return value as T;
}

function shortText(value: unknown, limit: number): string {
  if (typeof value !== "string" || !value.trim() || value.length > limit) return invalid();
  return value.trim();
}

function numbers(value: unknown, min: number, max: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return invalid();
  return value;
}

function list(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) return invalid();
  return value;
}

export function parseVisionResult(value: unknown): VisionResult {
  const fields = object(value);
  const proposal = object(fields.prediction);
  const category = proposal.category;
  const reviewReason = proposal.reviewReason === null ? null : shortText(proposal.reviewReason, 220);
  if (!isGarmentCategory(category) && (category !== null || !reviewReason)) return invalid();
  if (proposal.containsWearer !== undefined && typeof proposal.containsWearer !== "boolean") return invalid();
  const product = proposal.product === undefined ? undefined : object(proposal.product);
  const productCategory = product?.category;
  const features: Record<string, { value: string; margin: number }> = {};
  if (product?.features !== undefined) {
    for (const [key, entry] of Object.entries(object(product.features))) {
      if (!["neckline", "sleeveType", "sleeveLength", "strapType", "garmentLength", "silhouette",
        "fit", "pattern", "outerwearClosure"].includes(key)) return invalid();
      const item = object(entry);
      features[key] = { value: shortText(item.value, 100), margin: numbers(item.margin, 0, 2) };
    }
  }
  const prediction = {
    ...(product ? { product: {
      category: isGarmentCategory(productCategory) ? productCategory : invalid(),
      subcategory: shortText(product.subcategory, 100),
      categoryGap: numbers(product.categoryGap, 0, 2),
      subtypeGap: numbers(product.subtypeGap, 0, 2),
      ...(Object.keys(features).length ? { features } : {}),
    } } : {}),
    category,
    reviewReason,
    ...(proposal.reviewCode === undefined ? {} :
      { reviewCode: choice(proposal.reviewCode, ["category", "foreground", "unsupported", "multiple", "crop"]) }),
    ...(proposal.categorySource === undefined ? {} :
      { categorySource: choice(proposal.categorySource, ["model", "geometry", "combined"]) }),
    ...(proposal.subtypeSource === undefined ? {} :
      { subtypeSource: choice(proposal.subtypeSource, ["model", "geometry", "combined"]) }),
    ...(proposal.containsWearer !== undefined ? { containsWearer: proposal.containsWearer } : {}),
    subcategory: proposal.subcategory === null ? null : shortText(proposal.subcategory, 100),
    scores: list(proposal.scores, 16).map((value) => {
      const score = object(value);
      return { label: shortText(score.label, 100), similarity: numbers(score.similarity, -1, 1) };
    }),
  };
  const palette = list(fields.palette, 5).map((value) => {
    const item = object(value);
    const hex = shortText(item.hex, 7);
    let lab: [number, number, number] | undefined;
    if (item.lab !== undefined) {
      const values = list(item.lab, 3);
      lab = [numbers(values[0], 0, 100), numbers(values[1], -128, 127), numbers(values[2], -128, 127)];
    }
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return invalid();
    return {
      name: shortText(item.name, 48),
      ...(item.family === undefined ? {} : { family: shortText(item.family, 48) }),
      hex,
      ...(lab ? { lab } : {}),
      proportion: numbers(item.proportion, 0, 1),
    };
  });
  const attributes: NonNullable<GarmentAnalysis["attributes"]> = {};
  for (const [key, value] of Object.entries(object(fields.attributes))) {
    const attr = object(value);
    if (!attributeKeys.has(key) || (attr.kind !== "observable" && attr.kind !== "inferred")) return invalid();
    const inferred = ["style", "occasion", "season", "formality", "warmth"].includes(key);
    if (inferred !== (attr.kind === "inferred")) return invalid();
    const source = attr.source === undefined ? undefined : choice(attr.source, ["model", "image", "geometry"]);
    attributes[key] = { value: shortText(attr.value, 100), kind: attr.kind,
      ...(source ? { source } : {}),
      ...(attr.similarity === undefined && (source === "geometry" || source === "image") ? {} :
        { similarity: numbers(attr.similarity, -1, 1) }) };
  }
  const modelFields = object(fields.models);
  const modelKeys = ["segmentation", "classification", "attributePolicy", "colour"];
  if (modelFields.product !== undefined) modelKeys.push("product");
  if (modelFields.recognition !== undefined) modelKeys.push("recognition");
  const models = Object.fromEntries(modelKeys.map((key) =>
    [key, shortText(modelFields[key], 180)],
  ));
  return { name: shortText(fields.name, 120), prediction, palette, attributes, models };
}
