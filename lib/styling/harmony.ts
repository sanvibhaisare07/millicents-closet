import { clamp, deltaE, hueGap, type Colour } from "./colour.ts";
import type { Prepared } from "./garment.ts";

export type Harmony = "monochromatic" | "analogous" | "complementary" | "split-complementary" |
  "triadic" | "tonal" | "neutrals" | "neutral and accent" | "colour blocking" |
  "light and dark" | "muted" | "pastels" | "earth tones" | "jewel tones" | "denim";

export function colourPair(a: Colour, b: Colour) {
  const distance = deltaE(a.lab,b.lab);
  const light = Math.abs(a.lab[0]-b.lab[0]);
  const gap = a.hue == null || b.hue == null || a.neutral || b.neutral ? null : hueGap(a.hue,b.hue);
  const types: Harmony[] = [];
  const quiet = (x: Colour) => x.neutral || x.nearNeutral;
  const repeat = distance <= 14;
  const relate = gap != null && gap <= 50;
  const opposed = gap != null && gap >= 155;
  if ((gap != null && gap <= 16) || (a.neutral && b.neutral)) types.push("monochromatic");
  else if (relate) types.push("analogous");
  if (opposed) types.push("complementary");
  if (repeat || (relate && light < 35) || (quiet(a) && quiet(b) && light < 30)) types.push("tonal");
  if (quiet(a) && quiet(b)) types.push("neutrals");
  if ((a.foundation && !b.foundation) || (b.foundation && !a.foundation)) types.push("neutral and accent");
  if (a.denim || b.denim) types.push("denim");
  if (light >= 40) types.push("light and dark");
  if (a.muted && b.muted) types.push("muted");
  if (a.pastel && b.pastel) types.push("pastels");
  if (a.earth && b.earth) types.push("earth tones");
  if (a.jewel && b.jewel) types.push("jewel tones");
  if (a.vivid && b.vivid && gap != null && gap >= 55) types.push("colour blocking");

  const foundation = a.foundation || b.foundation;
  const shared = types.some(t => ["muted","pastels","earth tones","jewel tones"].includes(t));
  const dominant = Math.abs(a.intensity-b.intensity);
  // Wheel relationships are small bonuses. Similar intensity and lightness
  // can make two large, vivid fields compete even when hues are opposite.
  const harmony = 61 + (foundation ? 23 : 0) + (shared ? 12 : 0) + (repeat ? 15 : relate ? 11 : opposed ? 9 : 0)
    + 6*dominant + (a.denim || b.denim ? 5 : 0);
  const cohesion = 55 + (foundation ? 21 : 0) + (shared ? 13 : 0) +
    (repeat ? 30 : relate ? 14 : opposed ? 6 : 0) + (a.denim || b.denim ? 7 : 0);
  const separation = clamp(light/34);
  const contrast = 57 + 35*separation + (repeat ? 13 : 0) + (shared ? 8 : 0) -
    (light < 12 && a.tone === "dark" && b.tone === "dark" && !repeat ? 10 : 0);
  return { types, distance, light, repeat, harmony: clamp(harmony,100),
    cohesion: clamp(cohesion,100), contrast: clamp(contrast,100) };
}

// Collapse nearby hues before testing the three arcs of a wheel arrangement.
export function wheelGroups(colours: {colour: Colour; share: number}[]): Harmony[] {
  const hues: number[] = [];
  for (const {colour,share} of [...colours].sort((a,b) => b.share-a.share)) {
    const h = colour.hue;
    if (share >= .08 && !colour.neutral && !colour.nearNeutral && h != null &&
        hues.every(other => hueGap(h,other) > 20)) hues.push(h);
  }
  const types = new Set<Harmony>();
  for (let i=0; i<hues.length; i++) for (let j=i+1; j<hues.length; j++) for (let k=j+1; k<hues.length; k++) {
    const gaps = [hueGap(hues[i],hues[j]),hueGap(hues[i],hues[k]),hueGap(hues[j],hues[k])].sort((a,b)=>a-b);
    if (gaps.every(g => Math.abs(g-120) <= 18)) types.add("triadic");
    if (Math.abs(gaps[0]-60) <= 18 && gaps.slice(1).every(g => Math.abs(g-150) <= 18))
      types.add("split-complementary");
  }
  return [...types];
}

export function patternPair(a: Prepared, b: Prepared, repetition: number) {
  if (a.pattern === "unknown" || b.pattern === "unknown") return null;
  if (!a.printed || !b.printed) return { score: a.printed || b.printed ? 92 : 86, competition: 0 };
  const scalesKnown = a.scale != null && b.scale != null;
  const scaleGap = Math.abs((a.scale ?? .5)-(b.scale ?? .5));
  const density = Math.sqrt((a.density ?? .5)*(b.density ?? .5));
  const contrast = Math.sqrt((a.contrast ?? .5)*(b.contrast ?? .5));
  const competition = density*contrast*(1-scaleGap*.8);
  const score = 65 + (scalesKnown ? 18*scaleGap : 0) + 21*clamp(repetition*3) -
    48*competition - (a.pattern === b.pattern && scalesKnown && scaleGap < .15 ? 5 : 0);
  return { score: clamp(score,100), competition };
}
