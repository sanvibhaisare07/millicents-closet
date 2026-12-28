import references from "../colour-references.json" with { type: "json" };

export type Triple = readonly [number, number, number];
export interface Swatch {
  name?: string;
  family?: string;
  hex?: string;
  rgb?: Triple;
  lab?: Triple;
  /** Observed fraction of the garment, not of the outfit. */
  proportion?: number;
  /** Optional evidence quality in [0,1]. Never a CLIP similarity. */
  confidence?: number;
}
export type ColourInput = string | Swatch;
export const clamp = (n: number, max = 1) => Math.max(0, Math.min(max, n));
export const round = (n: number) => Math.round(n * 1000) / 1000;
export const hueGap = (a: number, b: number) => 180 - Math.abs(Math.abs(a - b) - 180);
export const deltaE = (a: Triple, b: Triple) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);

// Match the worker's D65 sRGB transform for named colours and legacy hex-only palettes.
function toLab(rgb: Triple): Triple {
  const [r,g,b] = rgb.map(x => x/255).map(x => x > .04045 ? ((x+.055)/1.055)**2.4 : x/12.92);
  const f = (t: number) => t > .008856 ? Math.cbrt(t) : 7.787*t + 16/116;
  const x = f((.4124564*r + .3575761*g + .1804375*b)/.95047);
  const y = f(.2126729*r + .7151522*g + .072175*b);
  const z = f((.0193339*r + .119192*g + .9503041*b)/1.08883);
  return [round(116*y-16), round(500*(x-y)), round(200*(y-z))];
}

function fromHex(value: string): Triple | undefined {
  const raw = value.trim().replace(/^#/, "");
  if (!/^(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(raw)) return;
  const h = raw.length === 3 ? raw.split("").map(x => x+x).join("") : raw;
  return [parseInt(h.slice(0,2),16), parseInt(h.slice(2,4),16), parseInt(h.slice(4),16)];
}

function hsl(rgb: Triple) {
  const [r,g,b] = rgb.map(n => n/255);
  const hi = Math.max(r,g,b), lo = Math.min(r,g,b), span = hi-lo;
  const lightness = (hi+lo)/2;
  const sector = hi === r ? (g-b)/span : hi === g ? 2+(b-r)/span : 4+(r-g)/span;
  return { hue: span ? round((sector*60+360)%360) : null,
    saturation: span ? round(span/(1-Math.abs(2*lightness-1))) : 0, lightness: round(lightness) };
}

const names = Object.entries(references).flatMap(([family, shades]) =>
  Object.entries(shades).map(([name, hex]) => ({ name, hex, family, lab: toLab(fromHex(hex)!) })));
const aliases = new Map([["gray","Grey"],["denim","Denim Blue"],["navy blue","Navy"],
  ["dark brown","Chocolate"],["off-white","Ivory"],["sage green","Sage"],["olive green","Olive"]]);

export function describeColour(input: ColourInput) {
  const value = typeof input === "string" ? { name: input } : input;
  const label = value.name?.trim() ?? "";
  const key = aliases.get(label.toLowerCase()) ?? label;
  const ref = names.find(v => v.name.toLowerCase() === key.toLowerCase());
  const rgb = value.rgb ?? fromHex(value.hex ?? ref?.hex ?? label);
  if (!rgb || rgb.length !== 3 || !rgb.every(n => Number.isInteger(n) && n >= 0 && n <= 255)) return null;
  const hex = "#" + rgb.map(n => n.toString(16).padStart(2, "0")).join("").toUpperCase();
  const computed = toLab(rgb);
  const lab: Triple = value.lab?.length === 3 && deltaE(value.lab,computed) < 1
    ? [value.lab[0], value.lab[1], value.lab[2]] : computed;
  const nearest = names.reduce((a,b) => deltaE(a.lab,lab) <= deltaE(b.lab,lab) ? a : b);
  const name = ref?.name ?? (label && !fromHex(label) ? label : deltaE(nearest.lab,lab) < 8 ? nearest.name : hex);
  const family = value.family || ref?.family || nearest.family;
  const { hue, saturation, lightness } = hsl(rgb);
  const [l,a,b] = lab;
  const chroma = Math.hypot(a,b);
  const neutral = chroma < 8;
  const nearNeutral = !neutral && (chroma < 20 || family === "Neutral");
  const intensity = round(clamp(chroma/75));
  const muted = !neutral && chroma < 35;
  const vivid = chroma >= 50 && saturation >= .48;
  // Project onto a warm/cool axis. A small projection has no reliable sign.
  const warmth = .35*a+.94*b;
  const temperature = neutral || Math.abs(warmth) < 8 || (value.confidence ?? 1) < .45
    ? null : warmth > 0 ? "warm" : "cool";
  const tone = l < 35 ? "dark" : l >= 70 ? "light" : "medium";
  const denim = name === "Denim Blue";
  const foundation = neutral || nearNeutral || denim || (muted && (tone === "dark" || family === "Brown"));
  const pastel = tone === "light" && !neutral && family !== "Neutral" && chroma < 44;
  const earth = ["Brown","Neutral"].includes(family) && b > 6 ||
    (family === "Green" && b > 7 && muted) || name === "Rust";
  const jewel = l >= 21 && l < 56 && chroma >= 29 && saturation > .44 &&
    ["Red","Green","Blue","Purple","Teal"].includes(family);
  return { name, family, hex, rgb: [...rgb] as Triple, lab, hue, saturation, lightness, tone,
    neutral, nearNeutral, temperature, intensity, muted, vivid, foundation, denim, pastel, earth, jewel };
}

export type Colour = NonNullable<ReturnType<typeof describeColour>>;
