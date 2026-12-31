import type { FittingStatus } from "../fitting/contract.ts";
import type { StudioLook } from "../wardrobe-server/studio-outfits.ts";
import { availableLayers, type SelectedGarmentLayers } from "./outfits.ts";
import { fetchFitting } from "./wardrobe-client.ts";
import type { WardrobeGarment } from "./wardrobe-contract.ts";

type Layer = StudioLook["layers"][number];
export type PreparedFit = { updatedAt: string; fitting: FittingStatus };
export type PreparedFits = Map<string, PreparedFit>;

async function loadPng(asset: string, signal: AbortSignal) {
  const response = await fetch(asset, { signal, cache: "no-store" });
  if (!response.ok || response.headers.get("Content-Type") !== "image/png") throw Error("Missing fitted image");
  const png = await response.blob();
  // Keep the exact decoded bytes alive for the visible independent layer. The
  // normal fitting endpoint is no-store, so reusing its URL could fail mid-swap.
  const image = new Image();
  image.src = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(png);
  });
  await image.decode();
  return image.src;
}

async function loadLayer({ id, asset }: Layer, signal: AbortSignal): Promise<FittingStatus> {
  const fitting = await fetchFitting(id, signal);
  if (fitting.status !== "ready" || fitting.needsInputChange || !asset ||
      fitting.asset !== asset || !asset.startsWith("/api/garments/" + encodeURIComponent(id) + "/fitting?asset="))
    throw Error("The fitted layer changed");
  return { ...fitting, asset: await loadPng(asset, signal) };
}

export async function prepareLook(looks: StudioLook[], start: number, direction: 1 | -1,
  garments: WardrobeGarment[], signal: AbortSignal, load = loadLayer) {
  const wardrobe = new Map(garments.map(g => [g.id, g]));
  const unavailable = new Set<string>();
  for (let i = start; i >= 0 && i < looks.length; i += direction) {
    signal.throwIfAborted();
    const look = looks[i];
    const selection: SelectedGarmentLayers = {};
    for (const layer of look.layers) selection[layer.role] = layer.id;
    const valid = availableLayers(selection, wardrobe);
    if (!(valid.Dresses || (valid.Tops && valid.Bottoms)) ||
        Object.keys(valid).length !== look.layers.length ||
        look.layers.some(l => valid[l.role] !== l.id || wardrobe.get(l.id)?.updatedAt !== l.updatedAt))
      throw Error("Your wardrobe changed. Refresh Studio and try again.");
    if (look.layers.some(l => unavailable.has(l.id))) continue;
    const fits: PreparedFits = new Map();
    await Promise.all(look.layers.map(async layer => {
      try {
        const fitting = await load(layer, signal);
        if (fitting.status !== "ready" || !fitting.asset || fitting.needsInputChange) throw Error();
        fits.set(layer.id, { fitting, updatedAt: layer.updatedAt });
      } catch {
        unavailable.add(layer.id);
      }
    }));
    signal.throwIfAborted();
    if (fits.size !== look.layers.length) continue;
    const available = looks.filter(l => l.layers.every(v => !unavailable.has(v.id)));
    return { selection, fits, looks: available, index: available.indexOf(look) };
  }
  throw Error("A fitted image couldn’t load. Your outfit is unchanged.");
}
