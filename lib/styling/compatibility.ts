import type { GarmentIntelligence } from "../studio/garment-intelligence.ts";
import { clamp, round } from "./colour.ts";
import { fromIntelligence, prepareGarment, type Prepared, type StyleGarment } from "./garment.ts";
import { colourPair, patternPair, wheelGroups, type Harmony } from "./harmony.ts";

export const scoringVersion = "colour-7.3";
export const defaultWeights = Object.freeze({
  colourHarmony: 30, paletteCohesion: 24, contrastBalance: 16, patternCompatibility: 18, accentBalance: 12,
});
type Factor = keyof typeof defaultWeights;
type Weights = Record<Factor, number>;
const factors = Object.keys(defaultWeights) as Factor[];
const slot = { Tops:"top", Bottoms:"bottom", Dresses:"one-piece", Outerwear:"outer layer" };
const order = Object.keys(slot);
const label = (g: Prepared) => g.subtype?.trim().toLowerCase() || slot[g.category];
const describe = (g: Prepared) => [g.palette[0]?.name.toLowerCase(), label(g)].filter(Boolean).join(" ");
const score = (value: number) => Math.round(clamp(value,100));
type Sample = { value: number; weight: number };
function average(samples: Sample[]) {
  const total = samples.reduce((s,r) => s+r.weight,0);
  return total ? score(samples.reduce((s,r) => s+r.value*r.weight,0)/total) : null;
}

function visibleLayers(items: readonly StyleGarment[]) {
  const layers = items.map(prepareGarment).sort((a,b)=>order.indexOf(a.category)-order.indexOf(b.category));
  const dress = layers.find(g=>g.category === "Dresses");
  const hasTop = layers.some(g=>g.category === "Tops");
  const hasBottom = layers.some(g=>g.category === "Bottoms");
  if (!items.length || layers.some(g=>!order.includes(g.category)) ||
      new Set(layers.map(g=>g.category)).size !== layers.length ||
      new Set(layers.map(g=>g.id)).size !== layers.length ||
      (dress && (hasBottom || (hasTop && !/^(overalls|dungarees)$/i.test(dress.subtype ?? ""))))) {
    throw new RangeError("Use distinct Studio layers with a one-piece or separates.");
  }
  const coat = layers.find(g=>g.category === "Outerwear");
  const outer = !coat ? 0 : coat.opening === "closed" ? .56 : coat.opening === "open" ? .24 : .4;
  // A closed outer layer mostly obscures the torso. The hem remains visible.
  const fractions = { Outerwear: outer, Tops: dress ? .16*(1-outer) : Math.max(.06,.46-.7*outer),
    Bottoms: .54-.3*outer, Dresses: (1-outer)*(hasTop ? .84 : 1) };
  const total = layers.reduce((s,g)=>s+fractions[g.category],0);
  return layers.map(g=>({...g, visibility: fractions[g.category]/total}));
}

interface FactorText { strength: number; text: string }
function uniqueText(facts: FactorText[]) {
  return [...new Set(facts.sort((a,b)=>b.strength-a.strength).map(f=>f.text))];
}
export function evaluateCompatibility(items: readonly StyleGarment[], overrides: Partial<Weights> = {}) {
  const weights: Weights = { ...defaultWeights, ...overrides };
  if (factors.some(k=>!Number.isFinite(weights[k]) || weights[k]<0) || !factors.some(k=>weights[k]>0))
    throw new RangeError("Choose nonnegative finite weights with at least one positive value.");
  const layers = visibleLayers(items);
  const positive: FactorText[] = [], conflicts: FactorText[] = [];
  const types = new Set<Harmony>();
  const samples: Record<Factor, Sample[]> = { colourHarmony:[], paletteCohesion:[], contrastBalance:[],
    patternCompatibility:[], accentBalance:[] };
  const colours = layers.flatMap(g=>g.palette.map(colour=>({ colour, layer:g, share:g.visibility*colour.coverage })));
  const known = colours.reduce((s,c)=>s+c.share,0);
  const neutralShare = colours.reduce((s,c)=>s+(c.colour.foundation ? c.share : 0),0);
  const prominent = colours.filter(c=>c.colour.vivid && c.share >= .1);
  const vividShare = colours.reduce((s,c)=>s+(c.colour.vivid ? c.share : 0),0);
  const wheel = wheelGroups(colours);
  for (const kind of wheel) types.add(kind);

  for (let i=0; i<layers.length; i++) {
    const a = layers[i];
    for (let j=i; j<layers.length; j++) {
      const b = layers[j];
      const internal = i === j;
      const pairWeight = a.visibility*b.visibility;
      let repetition = 0;
      for (const [x,first] of a.palette.entries()) for (const [y,second] of b.palette.entries()) {
        if (internal && y<=x) continue;
        const local = first.coverage*second.coverage;
        const weight = pairWeight*local*(internal ? .35 : 1);
        const pair = colourPair(first,second);
        samples.colourHarmony.push({value:pair.harmony,weight});
        samples.paletteCohesion.push({value:pair.cohesion,weight});
        samples.contrastBalance.push({value:pair.contrast,weight});
        if (local >= .06 && (internal ? a.visibility >= .2 : Math.min(a.visibility,b.visibility) >= .1))
          for (const kind of pair.types) types.add(kind);
        if (internal) continue;
        if (pair.repeat) {
          repetition += local;
          if ((x>0 || y>0) && local >= .05) {
            const [source,target,swatch] = x>0 ? [a,b,first] as const : [b,a,second] as const;
            positive.push({strength:1+weight, text:"The "+label(target)+" repeats the "+swatch.name.toLowerCase()+
              " "+(swatch.role === "accent" ? "accent" : "shade")+" in the "+label(source)+"."});
          }
        }
        if (x || y) continue;
        const names = "The "+describe(a)+" and "+describe(b);
        const mix = pair.types;
        const ending = pair.repeat ? " repeat a closely related shade." :
          mix.includes("earth tones") ? " share earthy undertones." :
          mix.includes("pastels") ? " keep the palette light and soft." :
          mix.includes("denim") ? " use denim to connect the palette." :
          mix.includes("light and dark") ? " create a clear light–dark contrast." :
          mix.includes("jewel tones") ? " share deep jewel tones." :
          mix.includes("muted") ? " share a muted finish." :
          mix.includes("complementary") ? " sit opposite each other on the colour wheel." :
          mix.includes("analogous") || mix.includes("monochromatic") ? " stay close in hue." :
          mix.includes("neutral and accent") ? " balance a quiet base with a stronger colour." :
          mix.includes("neutrals") || (first.foundation && second.foundation) ? " keep the palette understated." :
          mix.includes("colour blocking") ? " create distinct blocks of vivid colour." :
          pair.light >= 20 ? " separate the layers through a change in lightness." : null;
        if (ending) positive.push({strength:.35+weight,text:names+ending});
        if (first.tone==="dark" && second.tone==="dark" && pair.light<12 && !pair.repeat)
          conflicts.push({strength:weight,text:names+" may blend together in low light."});
      }
      if (internal) continue;
      const pattern = patternPair(a,b,repetition);
      if (pattern) {
        samples.patternCompatibility.push({value:pattern.score, weight:pairWeight});
        if (a.printed !== b.printed) {
          const [print,plain] = a.printed ? [a,b] : [b,a];
          positive.push({strength:.23+pairWeight,text:"The solid "+describe(plain)+" gives the "+print.pattern+
            " design on the "+label(print)+" space."});
        } else if (a.printed && b.printed) {
          const prints = "The "+a.pattern+" "+label(a)+" and "+b.pattern+" "+label(b);
          if (pattern.competition > .5)
            conflicts.push({strength:1+pairWeight,text:prints+" compete in density and contrast. Try a quieter layer."});
          else if (pattern.score>=72 && (repetition>.15 || (a.scale!=null && b.scale!=null && a.scale!==b.scale)))
            positive.push({strength:.65+pairWeight,text:prints+(repetition>.15 ?
              " share a repeated colour." : " use different print scales.")});
        }
      }
    }
  }
  if (wheel.length) {
    const hues = colours.filter(c=>c.share>=.08 && !c.colour.neutral && !c.colour.nearNeutral);
    positive.push({strength:.85,text:hues.map(c=>c.colour.name).join(", ")+" form a "+wheel[0]+" palette."});
  }
  let competition = 0;
  for (let i=0;i<prominent.length;i++) for (const b of prominent.slice(i+1)) {
    const a=prominent[i], pair=colourPair(a.colour,b.colour);
    if (!pair.repeat && !pair.types.includes("analogous") && !pair.types.includes("monochromatic")) {
      competition += Math.min(a.share,b.share)*(1-.55*clamp(pair.light/45));
    }
  }
  if (colours.length >= 2) {
    const accent = 80+10*neutralShare+8*(vividShare>0 && vividShare<=.3 ? 1 : 0)-65*competition;
    samples.accentBalance.push({value:accent,weight:known});
    if (competition>.24) conflicts.push({strength:.9,text:prominent.map(c=>c.colour.name).join(" and ")+
      " occupy large vivid areas. Reduce one colour to an accent for a calmer effect."});
    if (prominent.length===1 && neutralShare>=.42)
      positive.push({strength:.8,text:"The "+prominent[0].colour.name.toLowerCase()+" on the "+label(prominent[0].layer)+" stands out against the quieter colours."});
  }
  const isolated = layers.length===1 && layers[0].category==="Dresses";
  if (isolated && colours.length===1 && layers[0].pattern === "solid") {
    samples.paletteCohesion.push({value:90,weight:1});
    positive.push({strength:1,text:"The "+describe(layers[0])+" carries one continuous colour."});
  } else if (isolated && colours.length>=2) {
    positive.push({strength:.7,text:"The "+label(layers[0])+" combines "+
      colours.map(c=>c.colour.name.toLowerCase()).join(", ")+" within one piece."});
  }
  const breakdown = Object.fromEntries(factors.map(k=>[k,average(samples[k])])) as Record<Factor,number|null>;
  if (wheel.length && breakdown.colourHarmony != null) breakdown.colourHarmony = score(breakdown.colourHarmony+5);
  const available = factors.flatMap(k=>breakdown[k] == null ? [] : [{value:breakdown[k],weight:weights[k]}]);
  const overall = known === 0 ? null : average(available);
  const missing = layers.flatMap(g=>g.missing.map(field=>({id:g.id,field})));
  const confidence = score(100*layers.reduce((s,l)=>s+l.visibility*l.confidence,0));
  if (!positive.length && !conflicts.length && layers.length>1) {
    const [first,second] = layers.filter(g=>g.palette.length).sort((a,b)=>b.visibility-a.visibility);
    if (second) conflicts.push({strength:.1,text:"The "+describe(first)+" and "+describe(second)+
      " differ in hue but sit close in lightness. A lighter or darker shade could define the layers."});
  }
  const positiveFactors = uniqueText(positive), potentialConflicts = uniqueText(conflicts);
  const unknown = layers.filter(l=>!l.palette.length).map(label);
  const reason = unknown.length ? "Colour is missing for the "+unknown.join(" and ")+"."
    : overall==null ? "There is too little comparable evidence for these weights."
    : !positiveFactors.length && !potentialConflicts.length ?
      "The visible colours are "+colours.map(c=>c.colour.name.toLowerCase()).join(", ")+"." : "";
  const explanation = [positiveFactors[0],potentialConflicts[0] ?? positiveFactors[1],reason].filter(Boolean).join(" ");
  return { scoringVersion, overall:overall ?? 50, ...breakdown, confidence:overall==null ? 0 : confidence,
    status: overall==null ? "insufficient" : missing.length ? "partial" : "scored",
    harmonyTypes:[...types], positiveFactors, potentialConflicts, explanation, missing, weights,
    neutralShare:round(neutralShare), vividShare:round(vividShare), layers };
}

export type CompatibilityResult = ReturnType<typeof evaluateCompatibility>;
export function evaluateWardrobe(selection: readonly GarmentIntelligence[], weights?: Partial<Weights>) {
  return evaluateCompatibility(selection.map(fromIntelligence),weights);
}
