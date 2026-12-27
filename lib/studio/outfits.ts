import calibration from "../fitting/avatar.json" with { type: "json" };
import type { Adjustment, WearingMode } from "./adjustments.ts";

export const garmentCategories = ["Tops", "Bottoms", "Dresses", "Outerwear"] as const;
export type GarmentCategory = (typeof garmentCategories)[number];

export interface AvatarLayer {
  src: string;
  fitting?: unknown;
  adjustment?: Adjustment;
  underlayerClip?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function structure(result: unknown) {
  if (!result || typeof result !== "object" || !("structure" in result)) return;
  if (result.structure && typeof result.structure === "object") return result.structure as Record<string, unknown>;
}

function guide(result: unknown, key: string, field = "composition"): unknown {
  if (!result || typeof result !== "object") return;
  const value = (result as Record<string, unknown>)[field];
  if (value && typeof value === "object") return (value as Record<string, unknown>)[key];
}

function unitPair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 &&
    value.every(n => typeof n === "number" && n >= 0 && n <= 1);
}

// In normalized avatar coordinates. The photographed band covers the
// torso only. Side sleeves stay in front even when the top is tucked.
function waistPoints(top: unknown, bottom: unknown, tucked: boolean, front = false) {
  const span = guide(top, "torsoSpan");
  const edge = guide(bottom, "waistEdge");
  if (!unitPair(span) || span[0] >= span[1] || !Array.isArray(edge) || edge.length < 3 ||
      edge.length > 80 || !edge.every(unitPair) ||
      edge.some(([x, y], i) => y < .25 || y > .45 || (i > 0 && x <= edge[i-1][0]))) return;
  const first = edge[0], last = edge[edge.length-1];
  // A pointed hem measures only the tip. A sleeveless bodice can
  // turn entirely behind the band without clipping a hanging sleeve.
  if (tucked && structure(top)?.family === "structured corset") {
    return [[0, first[1]], ...edge, [1, last[1]], [1, 1], [0, 1]];
  }
  const left = tucked ? span[0] : Math.max(first[0], span[0]);
  const right = tucked ? span[1] : Math.min(last[0], span[1]);
  if (right <= left || right <= first[0] || left >= last[0]) return;
  if (front) {
    const width = last[0]-first[0];
    const arc = edge.filter(([x]) => x > first[0]+.27*width && x < last[0]-.27*width);
    if (arc.length < 3) return;
    const [a, y] = arc[0], [b, z] = arc[arc.length-1];
    const hem = structure(top)?.targetHemY;
    if (typeof hem !== "number" || hem/calibration.height < Math.max(y,z)+.006) return;
    const sideArc = (x: number, start: number, sign: number) => Array.from({length:12}, (_,i) => {
      const t = (i+1)/12;
      const drop = Math.min(.08,hem/calibration.height-start+.003);
      return [x+sign*width*.30*t, start+drop*t*t*(3-2*t)];
    });
    return [[a-.30*width, 1], ...sideArc(a,y,-1).reverse(), ...arc, ...sideArc(b,z,1), [b+.30*width, 1]];
  }
  const seam = edge.filter(([x]) => x > left && x < right);
  const arms = guide(top, "armpit", "targetLandmarks");
  const hems = guide(top, "hem", "targetLandmarks");
  const boundary = guide(top, "sleeveBoundary");
  const measured = edge, edgeLength = edge.length;
  function side(index: number, x: number, y: number) {
    if (tucked && Array.isArray(boundary) && boundary.length === 3) {
      const edge = boundary.map(row => Array.isArray(row) && row[index]);
      if (edge.every(unitPair) && edge[0][1] < edge[1][1] && edge[1][1] < edge[2][1] &&
          edge[0][1] <= y && edge[2][1] > y) {
        const start = y < edge[1][1] ? 0 : 1;
        const [x0, y0] = edge[start], [x1, y1] = edge[start+1];
        const contact = x0 + (x1-x0)*(y-y0)/(y1-y0);
        return [[contact, y], ...edge.slice(start+1), [x, edge[2][1]+.003]];
      }
    }
    const arm = Array.isArray(arms) && arms[index];
    const hem = Array.isArray(hems) && hems[index];
    const band = index === 0 ? first : last;
    if (tucked && edgeLength > 10 && unitPair(arm) && Math.abs(arm[1]-y) < .012 &&
        Math.abs(band[0]-x) > .05) {
      const seat = index ? measured[measured.length-2] : measured[1];
      const dy = Math.min(arm[1],seat[1]);
      return [[seat[0]+.22*(arm[0]-seat[0]), seat[1]-.002],
        [arm[0], dy-.004], [x,dy-.002]];
    }
    // Where a loose top hangs beyond the band, turn the exposed corners
    // inwards below the cuff. Keep the original curved waist edge intact.
    if (tucked && unitPair(arm) && unitPair(hem) && arm[1] < y - .012 &&
        Math.abs(band[0] - x) > .04 && hem[1] >= y - .012) {
      const drop = Math.min(.024, .85*(y-arm[1]));
      return [[x+.45*(band[0]-x), y-.19*drop], [x+.26*(band[0]-x), y-.47*drop], [x, y-drop]];
    }
    if (tucked && unitPair(arm) && unitPair(hem) && arm[1] > y && hem[1] > arm[1]) {
      return [arm, [x, hem[1]]];
    }
    return [[x, y]];
  }
  const points = [...side(0, left, first[1]).reverse(), ...seam, ...side(1, right, last[1]), [right, 1], [left, 1]];
  return points;
}

function polygonMask(points?: number[][]) {
  if (!points) return;
  const polygon = points.map(([x, y]) => [Math.round(x*10000), Math.round(y*10000)].join(",")).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10000 10000" preserveAspectRatio="none"><polygon points="${polygon}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export function waistPolygon(top: unknown, bottom: unknown, tucked: boolean) {
  return polygonMask(waistPoints(top, bottom, tucked));
}

// Only occlude small side returns where both sides of an opaque shirt
// actually reach the band. Release the edge before the photographed hem.
function coveredSides(top: unknown, waist: number) {
  const trace = guide(top, "waistCoverage");
  if (!Array.isArray(trace) || trace.length > 90) return;
  const rows = trace.filter(r => Array.isArray(r) && r.length === 3 &&
    r.every(x => typeof x === "number" && x >= 0 && x <= 1) && r[1] < r[2] &&
    r[0] >= (waist-12)/calibration.height && r[0] <= (waist+65)/calibration.height);
  if (rows.length < 7 || rows[0][0] > waist/calibration.height ||
      rows.some(([y], i) => i && (y <= rows[i-1][0] || y-rows[i-1][0] > .003))) return;
  const end = rows.pop()[0];
  const left = rows.map(([y, x]) => [x+.001, y]);
  const right = rows.map(([y, , x]) => [x-.001, y]);
  return [[0, 0], [1, 0], [1, rows[0][0]], ...right, [1, end], [1, 1], [0, 1],
    [0, end], ...left.reverse(), [0, rows[0][0]]];
}

// The underlayer mask remains just inside the photographed sleeve edge.
// Apply a small allowance only to the outer layer of the current outfit.
export function outerAllowance(inner: unknown, coat: unknown) {
  const base = structure(inner);
  const outer = structure(coat);
  if (!base || outer?.category !== "Outerwear" || outer.family === "vest") return 1;
  const bulky = /oversized|loose|boxy|sweater|sweatshirt|hoodie/i.test(
    [base.fit, base.subcategory, base.silhouette].join(" "));
  return bulky ? 1.045 : 1.02;
}

// The waist decision belongs to the combination. Never bake it into either PNG.
export function waistOverlap(top: unknown, bottom: unknown, tuck: WearingMode = "auto") {
  const shirt = structure(top);
  const pants = structure(bottom);
  const waist = pants?.targetWaistY;
  if (!shirt || typeof waist !== "number" || !Number.isFinite(waist) ||
      typeof shirt.targetHemY !== "number" || shirt.targetHemY < waist-12) {
    return { waistbandInFront: false };
  }
  const full = tuck === "tucked", front = tuck === "front";
  const short = ["micro-cropped", "cropped", "waist-length"].includes(String(shirt.targetRange));
  const automatic = tuck === "auto" && short && pants?.waistRise === "high" && shirt.targetHemY > waist;
  const cut = full || front || automatic ? waistPoints(top, bottom, full, front) : undefined;
  const waistbandInFront = full || automatic || Boolean(cut);
  // Keep the waistband intact under a tapering tip or flared peplum.
  const shaped = shirt.family === "structured corset" || shirt.family === "peplum";
  const bottomClip = !shaped && (!waistbandInFront || front) ? coveredSides(top, waist) : undefined;
  return { waistbandInFront, cut, bottomClip, mask: polygonMask(cut) };
}

// Anchor a local adjustment at the pelvis so the inseam and legs stay put.
export function riseProjection(layer?: AvatarLayer) {
  const waist = structure(layer?.fitting)?.targetWaistY;
  const pivot = calibration.landmarks.pelvisCenter[1];
  const depth = typeof waist === "number" ? pivot*calibration.height-waist : 0;
  return { pivot, scale: depth > 80 ? 1+(layer?.adjustment?.rise ?? 0)/depth : 1 };
}

// Project the same guides as the transformed image into the fixed body frame.
export function positionedFit(layer: AvatarLayer | undefined, lower: boolean) {
  const a = layer?.adjustment;
  const fit = layer?.fitting;
  if (!a || !fit || typeof fit !== "object" || (!a.rise && !a.rotation && !a.horizontal && !a.vertical &&
      a.scale === 100 && a.width === 100 && a.length === 100)) return fit;
  const {width:w, height:h, landmarks} = calibration;
  const cx = landmarks.waistCenter[0], cy = lower ? landmarks.waistCenter[1] : landmarks.neckBase[1];
  const rise = riseProjection(layer);
  const angle = a.rotation*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle);
  const point = (x: number, y: number) => {
    if (lower && y < rise.pivot) y = rise.pivot+(y-rise.pivot)*rise.scale;
    const u = (x-cx)*w*a.scale*a.width/10000, v = (y-cy)*h*a.scale*a.length/10000;
    return [cx+(a.horizontal+c*u-s*v)/w, cy+(a.vertical+s*u+c*v)/h];
  };
  const row = structure(fit);
  const key = lower ? "targetWaistY" : "targetHemY";
  const y = row?.[key];
  if (typeof y !== "number") return fit;
  const composition: Record<string, unknown> = {};
  for (const key of ["waistEdge", "sleeveBoundary"]) {
    const values = guide(fit,key);
    if (Array.isArray(values)) composition[key] = values.map(p => unitPair(p) ? point(...p) :
      Array.isArray(p) ? p.filter(unitPair).map(q => point(...q)) : []);
  }
  const span = guide(fit, "torsoSpan");
  if (unitPair(span)) composition.torsoSpan = span.map(x => point(x, y/h)[0]);
  const targetLandmarks: Record<string, unknown> = {};
  for (const key of ["armpit", "hem"]) {
    const pair = guide(fit, key, "targetLandmarks");
    if (Array.isArray(pair)) targetLandmarks[key] = pair.filter(unitPair).map(p => point(...p));
  }
  return { composition, targetLandmarks, structure: { ...row, [key]: point(cx, y/h)[1]*h } };
}

export interface GarmentMetadata {
  originalImage?: string;
  processedImage?: string;
  thumbnail?: string;
  segmentationMask?: string;
  subcategory?: string;
  colour?: string;
  secondaryColours?: string[];
  style?: string;
  pattern?: string;
  fabric?: string;
  neckline?: string;
  sleeveLength?: string;
  sleeveType?: string;
  waistRise?: string;
  garmentLength?: string;
  silhouette?: string;
  fit?: string;
  styleTags?: string[];
  occasionTags?: string[];
  landmarks?: Record<string, { x: number; y: number }>;
  fitting?: AvatarLayer;
}

export interface Garment {
  id: string;
  name: string;
  category: GarmentCategory | null;
  metadata: GarmentMetadata;
}

export interface AvatarAppearance {
  width: number;
  height: number;
  base: AvatarLayer;
  hair?: AvatarLayer;
  foreground?: AvatarLayer;
  shadow?: AvatarLayer;
}

export type SelectedGarmentLayers = Partial<Record<GarmentCategory, string>>;

export interface Outfit {
  layers: SelectedGarmentLayers;
}

export interface SavedOutfit extends Outfit {
  id: string;
  savedAt: string;
}

function allowsInnerTop(garment?: Garment) {
  return garment?.category === "Dresses" && /^(dungarees|overalls)$/i.test(garment.metadata.subcategory ?? "");
}

export function selectGarment(layers: SelectedGarmentLayers, garment: Garment, currentDress?: Garment): SelectedGarmentLayers {
  if (!garment.category) return layers;
  const next = { ...layers, [garment.category]: garment.id };
  if (garment.category === "Dresses") {
    if (!allowsInnerTop(garment)) delete next.Tops;
    delete next.Bottoms;
  } else if (garment.category === "Tops" || garment.category === "Bottoms") {
    if (garment.category === "Bottoms" || !allowsInnerTop(currentDress)) delete next.Dresses;
  }
  return next;
}

export function removeGarment(layers: SelectedGarmentLayers, category: GarmentCategory) {
  const next = { ...layers };
  delete next[category];
  return next;
}

export function filterGarments<T extends Garment>(garments: T[], category: GarmentCategory | "All", query: string) {
  const term = query.trim().toLowerCase();
  return garments.filter(({ name, category: slot, metadata }) => {
    if (category !== "All" && slot !== category) return false;
    return [
      name, slot, metadata.subcategory, metadata.colour, metadata.pattern, metadata.fabric,
      metadata.neckline, metadata.sleeveLength, metadata.garmentLength, metadata.silhouette,
      metadata.fit, metadata.style, ...(metadata.secondaryColours ?? []),
      ...(metadata.styleTags ?? []), ...(metadata.occasionTags ?? []),
    ].some((value) => value?.toLowerCase().includes(term));
  });
}

export function availableLayers(layers: SelectedGarmentLayers, garments: ReadonlyMap<string, Garment>) {
  let result: SelectedGarmentLayers = {};
  for (const category of garmentCategories) {
    const id = layers[category];
    const garment = id ? garments.get(id) : undefined;
    if (garment?.category === category) result = selectGarment(result, garment);
  }
  return result;
}
