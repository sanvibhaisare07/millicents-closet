import type { GarmentCategory } from "./outfits.ts";
import type { GarmentAnalysis, GarmentInput } from "./wardrobe-contract.ts";

type Prediction = NonNullable<GarmentAnalysis["prediction"]>;
type Source = "user" | "imported" | "model" | "geometry" | "combined" | "image" | "rule";
type Evidence<T> = {
  value: T;
  source: Source;
  // Cosine similarities and rank gaps are evidence, never probabilities.
  confidence: { metric: "similarity" | "margin"; value: number } | null;
} | null;
type Role = "base" | "mid" | "outer" | "bottom" | "one-piece";

export type GarmentIntelligence = {
  id: string;
  schemaVersion: "7.1";
  analysisVersion: string | null;
  category: Evidence<GarmentCategory>;
  subtype: Evidence<string>;
  recognition: { reviewReason: string | null; containsWearer: boolean | null; margin: number | null };
  appearance: {
    primaryColour: Evidence<string>;
    secondaryColours: Evidence<string[]>;
    palette: Evidence<NonNullable<GarmentAnalysis["palette"]>>;
    pattern: Evidence<string>;
    neckline: Evidence<string>;
    sleeveType: Evidence<string>;
    sleeveLength: Evidence<string>;
    straps: Evidence<string>;
    shoulderConstruction: Evidence<string>;
    torsoConstruction: Evidence<string>;
    garmentLength: Evidence<string>;
    waistRise: Evidence<string>;
    silhouette: Evidence<string>;
    fit: Evidence<string>;
    materialAppearance: Evidence<string>;
    texture: Evidence<string>;
    closure: Evidence<string>;
    construction: Evidence<string>;
  };
  styling: {
    roles: Evidence<Role[]>;
    formality: Evidence<string>;
    styleTags: Evidence<string[]>;
    occasions: Evidence<string[]>;
    seasons: Evidence<string[]>;
    estimatedWarmth: Evidence<string>;
  };
  corrections: Partial<GarmentInput>;
};

function fact<T>(value: T | null | undefined, source: Source, score?: number,
                 metric: "margin" | "similarity" = "similarity"): Evidence<T> {
  if (value == null || (Array.isArray(value) && !value.length)) return null;
  return { value, source, confidence: score == null ? null : { metric, value: score } };
}

function layering(category: GarmentCategory | null, subtype?: string, opening?: string): Role[] {
  if (!category) return [];
  if (category === "Bottoms") return ["bottom"];
  if (category === "Dresses") return ["one-piece"];
  if (/\b(cardigan|waistcoat|vest)\b/i.test(subtype ?? "")) {
    return /open/i.test(opening ?? "") || /^open /i.test(subtype ?? "") ? ["mid", "outer"] : ["base", "mid", "outer"];
  }
  return category === "Outerwear" ? ["outer"] : ["base"];
}

function broadMargin(p?: Prediction) {
  const [first, next] = p?.scores ?? [];
  return first && next && first.label === p?.category && first.similarity >= next.similarity ?
    Number((first.similarity - next.similarity).toFixed(5)) : null;
}

// Derive the effective view from durable evidence and independent overrides.
// Legacy rows do not need a migration, vision rerun or a new fitting revision.
export function garmentIntelligence(id: string, stored: GarmentInput, analysis: GarmentAnalysis,
                                   flags: { nameManual: boolean; categoryManual: boolean }): GarmentIntelligence {
  const p = analysis.prediction;
  const { category, subcategory, name, ...overrides } = stored;
  const corrections: Partial<GarmentInput> = { ...overrides };
  if (flags.nameManual) corrections.name = name;
  if (flags.categoryManual) Object.assign(corrections, { category, subcategory });
  const margin = broadMargin(p);
  const same = p && !p.reviewReason && p.category === category;
  const product = same && p.product?.category === category ? p.product : undefined;
  const source: Source = flags.categoryManual ? "user" : same ? p.categorySource ?? "model" : "imported";
  const detail: Source = flags.categoryManual ? "user" : same && p.subcategory === subcategory ?
    p.subtypeSource ?? (p.scores.some(s => s.label === subcategory) ? "model" : "imported") : "imported";
  const subtypeScore = detail === "model" ? p?.scores.find(s => s.label === subcategory)?.similarity : undefined;
  // An inference about a different garment category can conflict with a
  // correction. Keep the raw prediction for inspection and the colour samples.
  const attrs = same && !p.containsWearer ? analysis.attributes : undefined;
  const palette = p?.containsWearer ? undefined : analysis.palette;
  const names = [...new Set(palette?.map(c => c.name))];
  const primary = stored.colour ?? names[0];
  function attribute(key: string, user?: string, inferred = false) {
    if (user) return fact(user, "user");
    const item = attrs?.[key];
    if (!item && !inferred && !p?.containsWearer) {
      const feature = product?.features?.[key];
      if (feature) return fact(feature.value, "model", feature.margin, "margin");
    }
    if (!item || (item.kind === "inferred") !== inferred) return null;
    return fact(item.value, item.source ?? "model", item.similarity);
  }
  function tags(key: string, user?: string[]) {
    if (user) return fact(user, "user");
    const value = attribute(key, undefined, true);
    return value ? { ...value, value: [value.value] } : null;
  }
  const upper = category && category !== "Bottoms";
  const legged = category === "Bottoms" || (category === "Dresses" && /jumpsuit|romper|overall/i.test(subcategory ?? ""));
  const straps = category === "Tops" || category === "Dresses";
  const front = category === "Outerwear" ? attribute("outerwearClosure") : null;
  const open = upper ? attribute("construction") ?? (front && /open|closed/i.test(front.value) ? front : null) : null;
  const sleeveType = upper ? attribute("observedSleeve", stored.sleeveType) ?? attribute("sleeveType") : null;
  const length = upper ? attribute("sleeveLength", stored.sleeveLength) : null;
  const sleeveless = sleeveType?.value.toLowerCase() === "sleeveless";
  const hasSleeves = !sleeveless && (sleeveType || (length && length.value.toLowerCase() !== "sleeveless"));
  return {
    id, schemaVersion: "7.1", analysisVersion: analysis.models?.recognition ?? null,
    category: fact(category, source, source === "model" ? margin ?? undefined :
      source === "combined" ? product?.categoryGap : undefined, "margin"),
    subtype: category ? detail === "combined" && product?.subcategory === subcategory ?
      fact(subcategory, detail, product?.subtypeGap, "margin") : fact(subcategory, detail, subtypeScore) : null,
    recognition: { reviewReason: p?.reviewReason ?? null, containsWearer: p?.containsWearer ?? null, margin },
    corrections,
    appearance: {
      primaryColour: fact(primary, stored.colour ? "user" : "image"),
      secondaryColours: fact(stored.secondaryColours ?? names.slice(1).filter(n => n !== primary),
        stored.secondaryColours ? "user" : "image"),
      palette: fact(palette, "image"),
      pattern: attribute("pattern", stored.pattern),
      neckline: upper ? attribute("observedNeckline", stored.neckline) ?? attribute("neckline") : null,
      sleeveType,
      sleeveLength: sleeveless ? null : length,
      straps: straps && !hasSleeves ? attribute("strapType") : null,
      shoulderConstruction: upper ? attribute("shoulderConstruction") : null,
      torsoConstruction: upper ? attribute("torsoConstruction") : null,
      garmentLength: attribute("garmentLength", stored.garmentLength),
      waistRise: legged ? attribute("waistRise", stored.waistRise) : null,
      silhouette: attribute("silhouette", stored.silhouette),
      fit: attribute("fit", stored.fit),
      materialAppearance: attribute("materialAppearance", stored.fabric),
      texture: attribute("texture"),
      closure: attribute("closure") ?? (front && !open ? front : null),
      construction: open,
    },
    styling: {
      roles: fact(layering(category, subcategory, open?.value), "rule"),
      formality: attribute("formality", undefined, true),
      styleTags: tags("style", stored.styleTags),
      occasions: tags("occasion", stored.occasionTags),
      seasons: tags("season"),
      estimatedWarmth: attribute("warmth", undefined, true),
    },
  };
}
