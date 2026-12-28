import type { GarmentIntelligence } from "../studio/garment-intelligence.ts";
import type { GarmentCategory } from "../studio/outfits.ts";
import { clamp, deltaE, describeColour, round, type ColourInput, type Swatch } from "./colour.ts";

export interface StyleGarment {
  id: string;
  category: GarmentCategory;
  subtype?: string;
  palette?: readonly ColourInput[];
  pattern?: string;
  /** Optional observations on a 0–1 scale. */
  scale?: number;
  density?: number;
  contrast?: number;
  patternConfidence?: number;
  colourConfidence?: number;
  opening?: "open" | "partial" | "closed";
  /** Explicit corrections supersede imported and extracted values. */
  confirmed?: { primary?: ColourInput; secondary?: readonly ColourInput[]; pattern?: string };
}

export function fromIntelligence(item: GarmentIntelligence): StyleGarment {
  if (!item.category) throw new Error("A wardrobe layer needs a category.");
  const a = item.appearance;
  const opening = a.construction?.value.toLowerCase() ?? "";
  const primary = item.corrections.colour ?? (a.primaryColour?.source === "user" ? a.primaryColour.value : undefined);
  const secondary = item.corrections.secondaryColours ??
    (a.secondaryColours?.source === "user" ? a.secondaryColours.value : undefined);
  const names = [a.primaryColour?.value, ...(a.secondaryColours?.value ?? [])].filter((n): n is string => !!n);
  return {
    id: item.id, category: item.category.value, subtype: item.subtype?.value,
    palette: a.palette?.value.length ? a.palette.value : names,
    pattern: a.pattern?.value,
    confirmed: { primary, secondary, pattern: item.corrections.pattern ??
      (a.pattern?.source === "user" ? a.pattern.value : undefined) },
    opening: opening.includes("partial") ? "partial" : opening.includes("closed") ? "closed" :
      opening.includes("open") ? "open" : undefined,
  };
}

export const patternTypes = ["solid","stripe","floral","check","plaid","dot","animal","geometric",
  "graphic","abstract","colour block","mixed","unknown"] as const;
export type Pattern = typeof patternTypes[number];
const patterns: [RegExp, Pattern][] = [
  [/mixed|patchwork/, "mixed"], [/colou?r[ -]?block/, "colour block"], [/stripe/, "stripe"],
  [/floral|flower/, "floral"], [/plaid|tartan/, "plaid"], [/check|gingham|houndstooth/, "check"],
  [/dot/, "dot"], [/animal|leopard|zebra|snake/, "animal"], [/geometric|argyle|chevron/, "geometric"],
  [/graphic|logo|text print/, "graphic"], [/abstract/, "abstract"], [/^(solid|plain|unpatterned)$/, "solid"],
];
const number01 = (v?: number) => typeof v === "number" && Number.isFinite(v) ? clamp(v) : undefined;
const swatch = (v: ColourInput): Swatch => typeof v === "string" ? { name: v } : v;

export function prepareGarment(input: StyleGarment) {
  const missing: string[] = [];
  const confirmed = input.confirmed;
  const raw = (input.palette ?? []).map(swatch).filter(s => s && (s.proportion == null ||
    (Number.isFinite(s.proportion) && s.proportion >= .02 && s.proportion <= 1)));
  raw.sort((a,b) => (b.proportion ?? 0)-(a.proportion ?? 0));
  const list = [confirmed?.primary ?? raw[0], ...(confirmed?.secondary ?? raw.slice(1))];
  const primary = list[0] && describeColour(list[0]);
  const patternName = (confirmed?.pattern ?? input.pattern)?.trim().toLowerCase() ?? "";
  const pattern = patterns.find(([re]) => re.test(patternName))?.[1] ?? "unknown";
  const printed = pattern !== "solid" && pattern !== "unknown";
  if (!primary) missing.push("primary colour");
  if (pattern === "unknown") missing.push("pattern");
  const entries = list.flatMap((v,i) => {
    const c = v && describeColour(v);
    if (!c) {
      if (i) missing.push("unrecognised secondary colour");
      return [];
    }
    const user = i === 0 ? confirmed?.primary != null : confirmed?.secondary != null;
    const s = swatch(v);
    const measured = s.hex != null || s.rgb != null;
    const confidence = user ? 1 : number01(s.confidence) ?? number01(input.colourConfidence) ?? (measured ? .82 : .7);
    const proportion = number01(s.proportion) ?? (user && !i ? raw[0]?.proportion : undefined);
    return [{ ...c, temperature: confidence < .45 ? null : c.temperature, confidence, user, proportion }];
  });
  // A relabelled primary can now be the same shade as a measured secondary.
  // Keep the corrected primary and combine shares only for this correction.
  if (confirmed?.primary != null && primary && !confirmed.secondary) {
    for (let i=entries.length-1; i>0; i--) {
      if (entries[i].name.toLowerCase() !== primary.name.toLowerCase()) continue;
      if (entries[0].proportion != null && entries[i].proportion != null)
        entries[0].proportion += entries[i].proportion!;
      entries.splice(i,1);
    }
  }
  const known = entries.reduce((sum,e) => sum+(e.proportion ?? 0),0);
  const missingCount = entries.filter(e => e.proportion == null).length;
  const estimated = missingCount > 0 || Math.abs(1-known) > .08;
  if (estimated && entries.length > 1) missing.push("estimated colour shares");
  const portions = entries.map((e,i) => e.proportion ?? (known > 0 ?
    Math.max(.05,(1-known)/missingCount) : i ? .35/(entries.length-1) : .65));
  const total = portions.reduce((sum,x) => sum+x,0);
  const palette = entries.map((e,i) => ({
    ...e, coverage: total ? portions[i]/total : 0,
    role: i === 0 ? "dominant" : portions[i]/total >= .2 ? "secondary" : "accent",
  })).filter(e => e.coverage > 0);
  if (printed && palette.length < 2) missing.push("secondary print colours");
  const density = number01(input.density), scale = number01(input.scale);
  const observed = number01(input.contrast);
  const contrast = observed ?? (palette.length >= 2 ?
    clamp(Math.max(...palette.slice(1).map(c => deltaE(c.lab,palette[0].lab)*Math.sqrt(c.coverage/.5)))/75) : undefined);
  if (printed && (scale == null || density == null)) missing.push("print scale or density");
  if (printed && observed == null) missing.push(contrast == null ? "print contrast" : "estimated print contrast");
  if (input.category === "Outerwear" && !input.opening) missing.push("outerwear opening");
  const quality = palette.reduce((sum,c) => sum+c.confidence*c.coverage,0);
  const colourConfidence = quality * (primary ? 1 : .4) * (estimated && palette.length > 1 ? .84 : 1) *
    (printed && palette.length < 2 ? .77 : 1);
  if (palette.length && quality < .5) missing.push("low colour confidence");
  const patternConfidence = pattern === "unknown" ? 0 : confirmed?.pattern ? 1 : number01(input.patternConfidence) ?? .76;
  if (pattern !== "unknown" && patternConfidence < .5) missing.push("low pattern confidence");
  const confidence = round((.8*colourConfidence + .2*patternConfidence *
    (printed && (scale == null || density == null) ? .7 : 1)) *
    (input.category === "Outerwear" && !input.opening ? .9 : 1));
  return { id: input.id, category: input.category, subtype: input.subtype, opening: input.opening,
    palette, pattern, printed, density, scale, contrast, confidence, estimated, missing: [...new Set(missing)] };
}
export type Prepared = ReturnType<typeof prepareGarment>;
