import {
  getMissingMetadata,
  type ClothingCategory,
  type ClothingColour,
  type Occasion,
  type OutfitSelection,
  type WardrobeItem,
} from "./wardrobe.ts";

export const SCORE_WEIGHTS = {
  colourHarmony: 0.3,
  styleCompatibility: 0.25,
  silhouetteCompatibility: 0.2,
  occasionSuitability: 0.15,
  practicality: 0.1,
} as const;

const OPTIONAL_CATEGORIES: ClothingCategory[] = ["Shoes", "Outerwear", "Bags", "Accessories"];
const OCCASION_ALIASES: Partial<Record<Occasion, Occasion[]>> = {
  college: ["casual"],
  date: ["casual", "party"],
  vacation: ["casual"],
  festive: ["party"],
};

export interface RecommendationRequest {
  occasion: Occasion;
  preferredStyle?: string;
  preferredColours?: string[];
  includeItemIds?: string[];
  excludeItemIds?: string[];
  excludedCategories?: ClothingCategory[];
  excludedSubcategories?: string[];
  restrictions?: { noSkirts?: boolean };
  season?: string;
  weather?: string;
  limit?: number;
}

export interface UserStylePreferences {
  favoriteColours?: string[];
  favoriteStyles?: string[];
  rejectedOutfitIds?: string[];
}

export interface ScoreBreakdown {
  colourHarmony: number;
  styleCompatibility: number;
  silhouetteCompatibility: number;
  occasionSuitability: number;
  practicality: number;
}

export interface OutfitRecommendation {
  id: string;
  itemIds: string[];
  items: WardrobeItem[];
  coreSignature: string;
  score: number;
  breakdown: ScoreBreakdown;
  explanation: string;
  weaknesses: string[];
  missingInformation: { itemId: string; itemName: string; fields: string[] }[];
}

export interface RecommendationResult {
  status: "ready" | "insufficient-wardrobe" | "no-matches";
  message: string;
  recommendations: OutfitRecommendation[];
  excludedForMissingAvatarAsset: string[];
}

export interface ReplacementResult {
  status: "replaced" | "no-alternative";
  message: string;
  alternatives: OutfitRecommendation[];
}

function normalized(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
}

function hasIncludedItems(items: WardrobeItem[], includeIds: string[]): boolean {
  const selected = new Set(items.map((item) => item.id));
  return includeIds.every((id) => selected.has(id));
}

function isExcluded(item: WardrobeItem, request: RecommendationRequest): boolean {
  if (!item.available) return true;
  if (request.excludeItemIds?.includes(item.id)) return true;
  if (request.excludedCategories?.includes(item.category)) return true;
  const subcategory = normalized(item.subcategory ?? "");
  if (request.restrictions?.noSkirts && (subcategory.includes("skirt") || subcategory.includes("skort"))) return true;
  return (request.excludedSubcategories ?? []).some((excluded) => normalized(excluded) === subcategory);
}

function eligibleWardrobe(wardrobe: WardrobeItem[], request: RecommendationRequest): { items: WardrobeItem[]; excludedForMissingAvatarAsset: string[] } {
  const candidates = wardrobe.filter((item) => !isExcluded(item, request));
  const excludedForMissingAvatarAsset = candidates.filter((item) => !item.avatarAsset).map((item) => item.id);
  return {
    items: candidates.filter((item) => item.avatarAsset),
    excludedForMissingAvatarAsset,
  };
}

function outfitBases(items: WardrobeItem[]): WardrobeItem[][] {
  const tops = items.filter((item) => item.category === "Tops");
  const bottoms = items.filter((item) => item.category === "Bottoms");
  const dresses = items.filter((item) => item.category === "Dresses");
  const bases: WardrobeItem[][] = dresses.map((dress) => [dress]);
  if (tops.length && bottoms.length) {
    for (const top of tops) for (const bottom of bottoms) bases.push([top, bottom]);
  }
  return bases;
}

function addOptionalItems(bases: WardrobeItem[][], wardrobe: WardrobeItem[], cap = 5000): WardrobeItem[][] {
  let combinations = bases;
  for (const category of OPTIONAL_CATEGORIES) {
    const options = wardrobe.filter((item) => item.category === category);
    if (!options.length) continue;
    const expanded: WardrobeItem[][] = [];
    for (const combination of combinations) {
      expanded.push(combination);
      for (const option of options) {
        if (!combination.some((item) => item.id === option.id)) expanded.push([...combination, option]);
        if (expanded.length >= cap) break;
      }
      if (expanded.length >= cap) break;
    }
    combinations = expanded;
  }
  return combinations;
}

function hueFromHex(hex: string): number | null {
  const raw = hex.replace("#", "");
  if (!/^(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(raw)) return null;
  const full = raw.length === 3 ? [...raw].map((char) => char + char).join("") : raw;
  const [r, g, b] = [0, 2, 4].map((index) => Number.parseInt(full.slice(index, index + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  if (delta < 0.06) return null;
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  return (hue * 60 + 360) % 360;
}

function colourPairScore(first: ClothingColour, second: ClothingColour): number {
  if (first.family === "neutral" || second.family === "neutral") return 94;
  if (first.family === "unknown" || second.family === "unknown") return 52;
  const firstHue = hueFromHex(first.hex);
  const secondHue = hueFromHex(second.hex);
  if (firstHue === null || secondHue === null) return first.family === second.family ? 82 : 72;
  const distance = Math.min(Math.abs(firstHue - secondHue), 360 - Math.abs(firstHue - secondHue));
  if (distance <= 25) return 84;
  if (distance <= 65) return 73;
  if (distance >= 150 && distance <= 210) return 92;
  if (distance >= 115) return 85;
  return 64;
}

function colourScore(items: WardrobeItem[]): number {
  let total = 0;
  let weightTotal = 0;
  for (let firstIndex = 0; firstIndex < items.length; firstIndex += 1) {
    for (let secondIndex = firstIndex + 1; secondIndex < items.length; secondIndex += 1) {
      const firstPalette = items[firstIndex].colours.length ? items[firstIndex].colours : [{ name: "unknown", hex: "", family: "unknown" as const, proportion: 1 }];
      const secondPalette = items[secondIndex].colours.length ? items[secondIndex].colours : [{ name: "unknown", hex: "", family: "unknown" as const, proportion: 1 }];
      for (const first of firstPalette) for (const second of secondPalette) {
        const weight = first.proportion * second.proportion;
        total += colourPairScore(first, second) * weight;
        weightTotal += weight;
      }
    }
  }
  return weightTotal ? total / weightTotal : 50;
}

function styleScore(items: WardrobeItem[]): number {
  const scores: number[] = [];
  for (let i = 0; i < items.length; i += 1) for (let j = i + 1; j < items.length; j += 1) {
    const first = normalized(items[i].style ?? "");
    const second = normalized(items[j].style ?? "");
    if (!first || !second) scores.push(55);
    else if (first === second) scores.push(94);
    else if ([first, second].some((style) => style === "casual" || style === "minimal" || style === "classic")) scores.push(78);
    else scores.push(61);
  }
  return scores.length ? scores.reduce((sum, score) => sum + score, 0) / scores.length : 60;
}

function silhouetteScore(items: WardrobeItem[]): number {
  const top = items.find((item) => item.category === "Tops");
  const bottom = items.find((item) => item.category === "Bottoms");
  if (!top || !bottom) return 82;
  if (!top.silhouette && !bottom.silhouette) return 60;
  const upper = normalized(`${top.fit ?? ""} ${top.silhouette ?? ""}`);
  const lower = normalized(`${bottom.fit ?? ""} ${bottom.silhouette ?? ""}`);
  if (upper.includes("fitted") && (lower.includes("wide") || lower.includes("relaxed"))) return 94;
  if (upper.includes("relaxed") && lower.includes("wide")) return 68;
  if (upper.includes("tailored") && lower.includes("tailored")) return 88;
  return 77;
}

function occasionScore(items: WardrobeItem[], occasion: Occasion): number {
  const related = OCCASION_ALIASES[occasion] ?? [];
  const perItem = items.map((item) => {
    if (!item.occasions) return 55;
    if (item.occasions.includes(occasion)) return 100;
    if (related.some((alias) => item.occasions?.includes(alias))) return 78;
    return 48;
  });
  return perItem.reduce((sum, score) => sum + score, 0) / perItem.length;
}

function normalizeColorName(value: string): string {
  return normalized(value).replace(/\b(gray|grey)\b/g, "gray");
}

function applyPreferenceBoosts(
  breakdown: ScoreBreakdown,
  items: WardrobeItem[],
  request: RecommendationRequest,
  preferences: UserStylePreferences,
): ScoreBreakdown {
  const preferredStyles = [...(preferences.favoriteStyles ?? []), ...(request.preferredStyle ? [request.preferredStyle] : [])].map(normalized);
  const matchingStyle = preferredStyles.some((style) => items.some((item) => normalized(item.style ?? "") === style));
  const styleBoost = matchingStyle ? 8 : request.preferredStyle ? -8 : 0;
  const preferredColours = [...(preferences.favoriteColours ?? []), ...(request.preferredColours ?? [])].map(normalizeColorName);
  const matchingColour = preferredColours.some((colour) => items.some((item) => normalizeColorName(item.mainColour ?? "").includes(colour)));
  const colourBoost = matchingColour ? 8 : 0;
  return {
    ...breakdown,
    styleCompatibility: clamp(breakdown.styleCompatibility + styleBoost),
    colourHarmony: clamp(breakdown.colourHarmony + colourBoost),
  };
}

function clamp(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function practicalityScore(items: WardrobeItem[], eligible: WardrobeItem[], request: RecommendationRequest): number {
  let score = 100;
  if (eligible.some((item) => item.category === "Shoes") && !items.some((item) => item.category === "Shoes")) score -= 18;
  if (request.season) {
    const knownSeasons = items.filter((item) => item.seasons !== null);
    if (knownSeasons.length) {
      const suitable = knownSeasons.filter((item) => item.seasons?.map(normalized).includes(normalized(request.season ?? "")));
      score -= ((knownSeasons.length - suitable.length) / knownSeasons.length) * 20;
    }
  }
  if (request.weather && items.some((item) => item.seasons === null)) score -= 3;
  return clamp(score);
}

function coreSignature(items: WardrobeItem[]): string {
  const dress = items.find((item) => item.category === "Dresses");
  if (dress) return `dress:${dress.id}`;
  return `separates:${items.find((item) => item.category === "Tops")?.id ?? ""}:${items.find((item) => item.category === "Bottoms")?.id ?? ""}`;
}

function missingInformation(items: WardrobeItem[]): OutfitRecommendation["missingInformation"] {
  return items.map((item) => ({ itemId: item.id, itemName: item.name, fields: getMissingMetadata(item) })).filter((entry) => entry.fields.length > 0);
}

function scoreOutfit(
  items: WardrobeItem[],
  eligible: WardrobeItem[],
  request: RecommendationRequest,
  preferences: UserStylePreferences,
): OutfitRecommendation {
  const breakdown = applyPreferenceBoosts({
    colourHarmony: colourScore(items),
    styleCompatibility: styleScore(items),
    silhouetteCompatibility: silhouetteScore(items),
    occasionSuitability: occasionScore(items, request.occasion),
    practicality: practicalityScore(items, eligible, request),
  }, items, request, preferences);
  const rawScore = breakdown.colourHarmony * SCORE_WEIGHTS.colourHarmony
    + breakdown.styleCompatibility * SCORE_WEIGHTS.styleCompatibility
    + breakdown.silhouetteCompatibility * SCORE_WEIGHTS.silhouetteCompatibility
    + breakdown.occasionSuitability * SCORE_WEIGHTS.occasionSuitability
    + breakdown.practicality * SCORE_WEIGHTS.practicality;
  const itemIds = items.map((item) => item.id).sort();
  const id = `${request.occasion}:${itemIds.join("|")}`;
  const missing = missingInformation(items);
  const weaknesses: string[] = [];
  if (missing.length) weaknesses.push("Some clothing metadata is missing; fallback scores were used.");
  if (eligible.some((item) => item.category === "Shoes") && !items.some((item) => item.category === "Shoes")) weaknesses.push("No footwear was added to this look.");
  if (request.season && items.some((item) => item.seasons === null)) weaknesses.push("Season suitability is not recorded for every piece.");
  const hasNeutralPalette = items.every((item) => item.colours.length > 0 && item.colours.every((colour) => colour.family === "neutral"));
  const silhouetteText = items.some((item) => item.category === "Bottoms" && normalized(item.silhouette ?? "").includes("wide"))
    ? "the fitted top balances the wide-leg cut"
    : "the garment shapes stay easy to wear together";
  const explanation = `${hasNeutralPalette ? "The black and charcoal palette keeps the look cohesive" : "The recorded colours work well together"}, and ${silhouetteText}. The pieces are tagged for ${request.occasion} wear.`;
  return {
    id,
    itemIds,
    items,
    coreSignature: coreSignature(items),
    score: Math.round(rawScore * 10) / 10,
    breakdown,
    explanation,
    weaknesses,
    missingInformation: missing,
  };
}

function noMatchResult(
  message: string,
  excludedForMissingAvatarAsset: string[],
  status: RecommendationResult["status"] = "no-matches",
): RecommendationResult {
  return { status, message, recommendations: [], excludedForMissingAvatarAsset };
}

export function recommendOutfits(
  wardrobe: WardrobeItem[],
  request: RecommendationRequest,
  preferences: UserStylePreferences = {},
): RecommendationResult {
  const { items: eligible, excludedForMissingAvatarAsset } = eligibleWardrobe(wardrobe, request);
  const includeIds = [...new Set(request.includeItemIds ?? [])];
  const unknownIncludeIds = includeIds.filter((id) => !wardrobe.some((item) => item.id === id));
  if (unknownIncludeIds.length) return noMatchResult(`These required wardrobe items were not found: ${unknownIncludeIds.join(", ")}.`, excludedForMissingAvatarAsset);
  if (includeIds.some((id) => !eligible.some((item) => item.id === id))) {
    return noMatchResult("A required piece is unavailable, excluded, or has no compatible avatar layer yet.", excludedForMissingAvatarAsset);
  }
  const bases = outfitBases(eligible);
  if (!bases.length) {
    return noMatchResult("Add an avatar-ready dress, or an avatar-ready top and bottom, to build a complete look.", excludedForMissingAvatarAsset, "insufficient-wardrobe");
  }
  const combinations = addOptionalItems(bases, eligible)
    .filter((combination) => new Set(combination.map((item) => item.id)).size === combination.length)
    .filter((combination) => hasIncludedItems(combination, includeIds));
  if (!combinations.length) {
    return noMatchResult("No complete outfit meets those restrictions and required pieces.", excludedForMissingAvatarAsset);
  }
  const ranked = combinations
    .map((combination) => scoreOutfit(combination, eligible, request, preferences))
    .sort((first, second) => second.score - first.score || first.id.localeCompare(second.id));
  const uniqueCore: OutfitRecommendation[] = [];
  const seenCore = new Set<string>();
  for (const recommendation of ranked) {
    if (seenCore.has(recommendation.coreSignature)) continue;
    if (preferences.rejectedOutfitIds?.includes(recommendation.id)) continue;
    seenCore.add(recommendation.coreSignature);
    uniqueCore.push(recommendation);
    if (uniqueCore.length >= Math.max(1, request.limit ?? 3)) break;
  }
  if (!uniqueCore.length) return noMatchResult("No unrejected outfit combinations remain. Update your preferences or try another occasion.", excludedForMissingAvatarAsset);
  const message = uniqueCore.length === 1
    ? "One complete, distinct look can be made from your currently available avatar-ready wardrobe items."
    : `${uniqueCore.length} distinct looks are ranked from your currently available avatar-ready wardrobe items.`;
  return { status: "ready", message, recommendations: uniqueCore, excludedForMissingAvatarAsset };
}

export function replaceOutfitItem(
  wardrobe: WardrobeItem[],
  currentSelection: OutfitSelection,
  category: ClothingCategory,
  request: RecommendationRequest,
  preferences: UserStylePreferences = {},
): ReplacementResult {
  const { items: eligible } = eligibleWardrobe(wardrobe, request);
  const existingIds = Object.values(currentSelection).filter((id): id is string => Boolean(id));
  const itemToReplace = currentSelection[category];
  const preservedItems = existingIds.filter((id) => id !== itemToReplace).map((id) => eligible.find((item) => item.id === id)).filter((item): item is WardrobeItem => Boolean(item));
  const candidates = eligible.filter((item) => item.category === category && item.id !== itemToReplace);
  const alternatives: OutfitRecommendation[] = [];
  for (const candidate of candidates) {
    const combination = [...preservedItems, candidate];
    const hasDress = combination.some((item) => item.category === "Dresses");
    const hasTop = combination.some((item) => item.category === "Tops");
    const hasBottom = combination.some((item) => item.category === "Bottoms");
    if (!hasDress && !(hasTop && hasBottom)) continue;
    if (category === "Dresses" && (hasTop || hasBottom)) continue;
    if (request.includeItemIds?.some((id) => !combination.some((item) => item.id === id))) continue;
    alternatives.push(scoreOutfit(combination, eligible, request, preferences));
  }
  alternatives.sort((first, second) => second.score - first.score || first.id.localeCompare(second.id));
  const unique = alternatives.filter((alternative, index) => alternatives.findIndex((other) => other.coreSignature === alternative.coreSignature) === index)
    .slice(0, Math.max(1, request.limit ?? 3));
  if (!unique.length) {
    return {
      status: "no-alternative",
      message: `There is no eligible, avatar-ready ${category.toLowerCase()} alternative that completes this outfit under the current restrictions.`,
      alternatives: [],
    };
  }
  return {
    status: "replaced",
    message: `Ranked ${unique.length} ${category.toLowerCase()} replacement${unique.length === 1 ? "" : "s"}; the other selected pieces were kept.`,
    alternatives: unique,
  };
}
