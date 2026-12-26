import type { FittingStatus } from "../fitting/contract.ts";

export const controls = {
  horizontal: ["Left / right", -30, 30, 0],
  vertical: ["Up / down", -40, 40, 0],
  scale: ["Scale", 90, 110, 100],
  width: ["Width", 85, 115, 100],
  length: ["Length", 85, 115, 100],
  rise: ["Waist rise", -20, 20, 0],
  rotation: ["Rotation", -5, 5, 0],
} as const;
export type Adjustment = Record<keyof typeof controls, number>;
export type WearingMode = "auto" | "untucked" | "tucked" | "front";
export const fields = Object.keys(controls) as (keyof Adjustment)[];

export function readAdjustment(value?: string | null): Adjustment {
  let data;
  try { data = JSON.parse(value || "{}"); } catch { data = {}; }
  const fit = {} as Adjustment;
  for (const key of fields) {
    const [, min, max, fallback] = controls[key];
    const n = data?.[key];
    fit[key] = Number.isFinite(n) && n >= min && n <= max ? n : fallback;
  }
  return fit;
}

export function fitContext(records: { id?: string; result?: FittingStatus }[]) {
  const selected = records.filter(record => record.id);
  if (!selected.length || selected.some(({ result }) => result?.status !== "ready" || !result.revision)) return;
  const identities = selected.map(({ id, result }) => {
    const fit = result?.result as { avatarVersion?: string; algorithmVersion?: string } | undefined;
    return [id, fit?.avatarVersion, fit?.algorithmVersion, result?.profile, result?.revision];
  });
  if (identities.some(row => row.some(item => !item))) return;
  return "millicent-fit-v1:" + JSON.stringify(identities);
}

export function adjustmentKey(context: string, id: string, mode: WearingMode) {
  return context + ":" + mode + ":" + id;
}

export function layerTransform(adjustment?: Adjustment, allowance = 1, canvas = { width: 780, height: 2016 }) {
  const a = adjustment ?? readAdjustment();
  const transforms: string[] = [];
  if (a.horizontal || a.vertical) transforms.push(`translate(${100*a.horizontal/canvas.width}%, ${100*a.vertical/canvas.height}%)`);
  if (a.rotation) transforms.push(`rotate(${a.rotation}deg)`);
  const x = allowance*a.width*a.scale/10000, y = a.length*a.scale/10000;
  if (x !== 1 || y !== 1) transforms.push(`scale(${x}, ${y})`);
  return transforms.join(" ") || undefined;
}
