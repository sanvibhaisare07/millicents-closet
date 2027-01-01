import { advice } from "./advice.ts";
import { createOutfitService } from "../styling/generation/service.ts";
import type { GenerationOptions } from "../styling/generation/input.ts";
import type { FittingStatus } from "../fitting/contract.ts";
import { WardrobeError, type WardrobeGarment } from "../studio/wardrobe-contract.ts";

export type StudioRequest = Pick<GenerationOptions,
  "count" | "change" | "request" | "profile" | "selected" | "replace" | "removeOuterwear" | "skipSignatures">;

const service = createOutfitService();

export async function studioOutfits(input: unknown, wardrobe: WardrobeGarment[],
  status: (id: string) => Promise<FittingStatus>) {
  const fields = ["count", "change", "request", "profile", "selected", "replace", "removeOuterwear", "skipSignatures"];
  if (!input || typeof input !== "object" || Array.isArray(input) ||
      Object.keys(input).some(key => !fields.includes(key))) throw new WardrobeError("Invalid Studio request.");
  const options = input as StudioRequest;
  if (options.count !== undefined && (!Number.isInteger(options.count) || options.count < 1 || options.count > 5))
    throw new WardrobeError("Choose between one and five outfits.");
  const saved = new Map(wardrobe.map(g => [g.id, g]));
  const entries = [];
  // Bound concurrent SQLite reads. Look up existing fits without requesting new work.
  for (let i = 0; i < wardrobe.length; i += 8) {
    entries.push(...await Promise.all(wardrobe.slice(i, i+8).map(async g => ({
      intelligence: g.intelligence, revision: g.updatedAt, fitting: await status(g.id),
    }))));
  }
  const mode = options.replace ? "replace" : options.selected ? "complete" :
    options.request?.constraints?.requiredIds?.length ? "style" : "multiple";
  const result = service.generate(entries, { ...options, mode, count: options.count ?? 5, preview: "require" });
  const problem = result.conflicts[0];
  if (result.status === "invalid") throw new WardrobeError(problem.message);

  const looks = result.recommendations.map(r => ({
    signature: r.id,
    explanation: advice(r, result.recommendations[0], saved, options) || service.explain(r),
    layers: r.layers.map(({ id, role, asset }) => ({ id, role, asset: asset!, updatedAt: saved.get(id)!.updatedAt })),
  }));
  if (looks.length) return { looks, message: "" };
  let message = problem?.message || "I couldn’t complete this look. Try a different starting piece or review the exclusions.";
  if (!wardrobe.length) message = "Add garments to your wardrobe to generate an outfit.";
  else if (problem?.kind === "uncertain") message = "I need a confirmed garment detail to check that restriction. Review the piece in Wardrobe.";
  else if (problem?.kind === "structure") message = "Add a dress or both a top and a bottom to complete an outfit.";
  else if (problem?.kind === "preview") message = "No matching outfit has every fitted preview ready. Check fitting in Wardrobe.";
  else if (problem?.kind === "replacement") message = "I couldn’t find a replacement that keeps the other pieces. Try changing a different layer.";
  else if (result.diagnostics?.skipped && !result.diagnostics.considered)
    message = "No more outfits match these settings.";
  return { looks, message };
}
export type StudioResponse = Awaited<ReturnType<typeof studioOutfits>>;
export type StudioLook = StudioResponse["looks"][number];
