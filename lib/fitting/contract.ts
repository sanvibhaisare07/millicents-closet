import taxonomy from "./taxonomy.json" with { type: "json" };

const sleeveRows = ["shoulder", "sleeve", "armpit", "bust", "waist", "hem"] as const;
const skirtRows = ["waistband", "hip", "hem"] as const;
const legRows = ["waistband", "hip", "crotch", "openings", "hem"] as const;
const bodiceRows = ["neckline", "bust", "waist", "hem"] as const;

export const fittingRows = {
  asymmetric: bodiceRows,
  outer: bodiceRows,
  open: bodiceRows,
  vest: bodiceRows,
  coat: bodiceRows,
  "cropped-outer": bodiceRows,
  dress: bodiceRows,
  "mini-dress": bodiceRows,
  "midi-dress": bodiceRows,
  "maxi-dress": bodiceRows,
  jumpsuit: ["neckline", "bust", "waist", ...legRows],
  bottom: skirtRows,
  pants: legRows,
  wide: legRows,
  flare: legRows,
  shorts: legRows,
  skirt: skirtRows,
  mini: skirtRows,
  midi: skirtRows,
  maxi: skirtRows,
  "flared-skirt": skirtRows,
  camisole: ["shoulder", "neckline", "bust", "waist", "hem"],
  tank: ["shoulder", "neckline", "bust", "waist", "hem"],
  strapless: ["neckline", "bust", "waist", "hem"],
  tee: sleeveRows,
  "off-shoulder": sleeveRows,
} as const;

export type GarmentFitProfile = keyof typeof fittingRows;
export type FittingProfile = GarmentFitProfile | "auto";

export function underlayerClip(result: unknown): string | undefined {
  if (!result || typeof result !== "object" || !("underlayerOutline" in result)) return;
  const points = result.underlayerOutline;
  if (!Array.isArray(points) || points.length < 3 || points.length > 128 ||
      !points.every(pair => Array.isArray(pair) && pair.length === 2 &&
        pair.every(value => typeof value === "number" && value >= 0 && value <= 1))) return;
  return "polygon(" + points.map(([x, y]) => (x * 100) + "% " + (y * 100) + "%").join(", ") + ")";
}
export const fittingWorkerFailures = ["segmentation", "structure", "landmarks", "transformation", "surface", "occlusion", "composition", "asset", "worker"] as const;
export type FittingWorkerFailure = (typeof fittingWorkerFailures)[number];
export type FittingStatus = {
  status: "unsupported" | "unavailable" | "idle" | "queued" | "fitting" | "ready" | "failed";
  profile?: FittingProfile;
  revision?: string;
  sourceVersion?: string;
  asset?: string;
  message?: string;
  needsInputChange?: boolean;
  failureKind?: FittingWorkerFailure | "metadata" | "processing" | "rendering";
  result?: unknown;
};

const profiles = new Map<string, GarmentFitProfile>([
  ["camisole", "camisole"], ["cami", "camisole"], ["cami top", "camisole"], ["camisole top", "camisole"],
  ["spaghetti strap top", "camisole"], ["tank top", "tank"], ["tank", "tank"],
  ["strapless top", "strapless"], ["bandeau top", "strapless"], ["strapless", "strapless"],
  ["corset", "strapless"], ["corset top", "strapless"], ["corset style top", "strapless"],
  ["t shirt", "tee"], ["tee", "tee"], ["short sleeve t shirt", "tee"], ["short sleeved t shirt", "tee"],
  ["crop t shirt", "tee"], ["cropped t shirt", "tee"], ["fitted t shirt", "tee"], ["loose t shirt", "tee"],
  ["oversized t shirt", "tee"], ["raglan t shirt", "tee"], ["raglan sleeve t shirt", "tee"],
  ["long sleeve top", "tee"], ["long sleeved top", "tee"],
  ["long sleeve t shirt", "tee"], ["long sleeved t shirt", "tee"],
  ["sweater", "tee"], ["sweatshirt", "tee"], ["pullover", "tee"], ["shirt", "tee"],
  ["button up shirt", "tee"], ["button down shirt", "tee"], ["blouse", "tee"], ["puff sleeve top", "tee"],
  ["puff sleeve blouse", "tee"], ["puff sleeved blouse", "tee"],
  ["off shoulder top", "off-shoulder"], ["off the shoulder top", "off-shoulder"],
]);

function normalise(value?: string | null) {
  return value?.normalize("NFKC").trim().toLowerCase().replace(/[-_‐‑–—]+/g, " ")
    .replace(/\s+/g, " ").replace(/\bt\s?shirts?\b/g, "t shirt") ?? "";
}

const families = new Map<string, GarmentFitProfile>();
for (const [category, groups] of Object.entries(taxonomy)) {
  for (const [family, names] of Object.entries(groups)) {
    if (!Object.hasOwn(fittingRows, family)) continue;
    for (const label of names) families.set(normalise(category + " " + label), family as GarmentFitProfile);
  }
}

// A product image has no body scale. A length named only by the product
// encoder must not replace the automatic drape of an isolated dress.
export function fittingSubtype(category: string | null, subtype: string | null,
                               manual: boolean, prediction?: {
  product?: { subcategory: string };
  subtypeSource?: string;
} | null): string | null {
  if (!manual && category === "Dresses" && subtype && /^(Mini|Midi|Maxi) Dress$/.test(subtype) &&
      prediction?.subtypeSource === "combined" && prediction.product?.subcategory === subtype) {
    return null;
  }
  return subtype;
}

export function fittingProfile(category: string | null, subtype: string | null, structure?: {
  neckline?: string | null;
  sleeveLength?: string | null;
  sleeveType?: string;
  strapType?: string;
}): FittingProfile | undefined {
  const group = normalise(category);
  const raw = normalise(subtype);
  const type = group === "bottoms" ? raw.replace(/\b(?:low|mid|medium|high) (?:rise|waisted)\b/g, "").trim().replace(/\s+/g, " ") : raw;
  const family = families.get(normalise(group + " " + type));
  if (group === "bottoms" && (!type || type === "bottoms" || type === "pants")) return "bottom";
  if (group === "outerwear" && !type) return "outer";
  if (group === "dresses" && !type) return "dress";
  if (group !== "tops") return family;
  if (["halter", "halter neck"].includes(normalise(structure?.neckline)) &&
      (!type || type === "top" || type === "sleeveless top")) return "asymmetric";
  if (family === "asymmetric") return family;
  const known = family ?? profiles.get(type);
  if (known === "camisole" || known === "tank" || known === "strapless") return known;
  if (!known && type && type !== "top" && !taxonomy.Tops.auto.some(label => normalise(label) === type)) return undefined;
  if (["off shoulder", "off the shoulder"].includes(normalise(structure?.neckline))) return "off-shoulder";
  if (known) return known;
  const strap = normalise(structure?.strapType);
  if (strap === "spaghetti straps") return "camisole";
  if (strap === "wide shoulder straps") return "tank";
  if (strap === "strapless") return "strapless";
  if (/^(short|three quarter|long) sleeves?$/.test(normalise(structure?.sleeveLength)) ||
      ["set in sleeve", "raglan sleeve", "puff sleeve", "bell sleeve"].includes(normalise(structure?.sleeveType))) return "tee";
  return "auto";
}
