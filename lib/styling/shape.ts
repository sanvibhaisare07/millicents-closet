import calibration from "../fitting/avatar.json" with { type: "json" };
import type { FittingStatus } from "../fitting/contract.ts";
import type { GarmentIntelligence } from "../studio/garment-intelligence.ts";
import { clamp, round } from "./colour.ts";
import { fromIntelligence, type StyleGarment } from "./garment.ts";

export interface ShapeInput extends StyleGarment {
  styling?: GarmentIntelligence["styling"];
  fit?: string;
  silhouette?: string;
  garmentLength?: string;
  waistRise?: string;
  neckline?: string;
  sleeveType?: string;
  sleeveLength?: string;
  shoulderConstruction?: string;
  torsoConstruction?: string;
  hemShape?: string;
  material?: string;
  /** Quality from the caller, never raw model similarity. */
  evidenceQuality?: number;
  geometry?: unknown;
  fitting?: FittingStatus;
  warnings?: readonly string[];
}

function record(x: unknown): Record<string,unknown> {
  return x && typeof x === "object" && !Array.isArray(x) ? x as Record<string,unknown> : {};
}
const string = (x: unknown) => typeof x==="string" ? x : undefined;
const words = (...values: (string|undefined)[]) => values.filter(Boolean).join(" ").toLowerCase()
  .replace(/[-_]+/g," ").replace(/\s+/g," ").trim();
function match<T extends string>(text:string, rules: readonly (readonly [RegExp,T])[]): T|null {
  return rules.find(([re])=>re.test(text))?.[1] ?? null;
}

export function shapeFromIntelligence(item: GarmentIntelligence, fitting?: FittingStatus,
                                      warnings: readonly string[] = []): ShapeInput {
  const base=fromIntelligence(item), a=item.appearance, c=item.corrections;
  const user=item.category?.source==="user";
  const uncertain=!user && (item.recognition.reviewReason ||
    (item.category?.source==="model" && item.recognition.margin!=null && item.recognition.margin<.01));
  return { ...base, styling:item.styling, fit:c.fit ?? a.fit?.value, silhouette:c.silhouette ?? a.silhouette?.value,
    garmentLength:c.garmentLength ?? a.garmentLength?.value, waistRise:c.waistRise ?? a.waistRise?.value,
    neckline:c.neckline ?? a.neckline?.value, sleeveType:c.sleeveType ?? a.sleeveType?.value ?? a.straps?.value,
    sleeveLength:c.sleeveLength ?? a.sleeveLength?.value, shoulderConstruction:a.shoulderConstruction?.value,
    torsoConstruction:a.torsoConstruction?.value, material:c.fabric ?? a.materialAppearance?.value,
    evidenceQuality:uncertain ? .4 : user ? .95 : .78, fitting, warnings, geometry:fitting?.result };
}

// These are projected spans on the avatar canvas. Never infer ease from a fitted mesh.
function geometry(input: ShapeInput) {
  const raw=record(input.geometry ?? input.fitting?.result);
  const valid=raw.avatarVersion===calibration.version && (!raw.garmentId || raw.garmentId===input.id) &&
    (!record(raw.structure).category || record(raw.structure).category===input.category);
  const points=record(valid && raw.targetLandmarks), structure=record(valid && raw.structure);
  function line(key:string) {
    const p=points[key];
    if (!Array.isArray(p) || p.length!==2 || !p.every(row=>Array.isArray(row) && row.length===2 &&
        row.every(n=>typeof n==="number" && n>=0 && n<=1)) || p[0][0]>=p[1][0]) return null;
    return { width:round(p[1][0]-p[0][0]), y:round((p[0][1]+p[1][1])/2), tilt:round(p[1][1]-p[0][1]) };
  }
  const waist=line("waistband") ?? line("waist"), hem=line("hem");
  const target=(key:string)=>{
    const n=structure[key];
    return typeof n==="number" && n>0 && n<=calibration.height ? round(n/calibration.height) : null;
  };
  const spans={shoulder:line("shoulder")?.width ?? null, bust:line("bust")?.width ?? null,
    waist:waist?.width ?? null, hip:line("hip")?.width ?? null, hem:hem?.width ?? null};
  return {structure, spans, hemY:hem?.y ?? target("targetHemY"), tilt:hem?.tilt ?? null,
    waistY:waist?.y ?? target("targetWaistY"), rejected:Object.keys(raw).length>0 && !valid};
}

const necks = [
  [/off (the )?shoulder/,"off-shoulder"],[/one shoulder/,"one-shoulder"],[/sweetheart/,"sweetheart"],
  [/strapless|bandeau|tube top/,"strapless"],[/asymmetr/,"asymmetric"],[/mock/,"mock"],
  [/turtle|roll neck/,"turtleneck"],[/halter/,"halter"],[/cowl/,"cowl"],[/boat/,"boat"],
  [/collar(?!less)|button down shirt/,"collared"],[/scoop/,"scoop"],[/square/,"square"],
  [/\bv( neck)?\b/,"v-neck"],[/crew/,"crew"],
] as const;
const sleeves = [
  [/sleeveless|strapless|tank top|camisole|halter|bandeau|waistcoat|\bvest\b/,"sleeveless"],
  [/spaghetti|thin strap/,"thin straps"],[/wide strap/,"wide straps"],[/cold shoulder/,"cold-shoulder"],
  [/off (the )?shoulder/,"off-shoulder"],[/one sleeve|one shoulder/,"one sleeve"],[/asymmetr/,"asymmetric"],
  [/balloon/,"balloon"],[/puff/,"puff"],[/bell/,"bell"],[/oversized sleeve|voluminous/,"oversized"],
  [/\bcap\b/,"cap"],[/\bshort\b/,"short"],[/\blong\b(?! coat)/,"long"],[/narrow|slim/,"narrow"],[/regular/,"regular"],
] as const;
export function describeShape(input: ShapeInput) {
  const projection=geometry(input), s=projection.structure;
  const top=input.category==="Tops", outer=input.category==="Outerwear", bottom=input.category==="Bottoms";
  const lower=bottom || input.category==="Dresses";
  const type=words(input.subtype);
  const fitText=words(input.fit ?? words(input.silhouette,string(s.fit),type));
  const shape=words(input.silhouette ?? string(s.silhouette) ?? string(s.legSilhouette) ?? string(s.skirtSilhouette),
    input.torsoConstruction,type);
  const fit=match(fitText,[[/bodycon|body con/,"bodycon"],[/oversized|baggy/,"oversized"],
    [/relaxed|loose/,"relaxed"],[/slim|skinny/,"slim"],[/fitted|tight|corset|leggings/,"fitted"],[/regular/,"regular"]]);
  const cut=match(shape,[[/peplum/,"peplum"],[/a line/,"a-line"],[/wide leg|baggy|palazzo/,"wide-leg"],
    [/flar|bootcut/,"flared"],[/taper|skinny/,"tapered"],[/boxy/,"boxy"],[/straight/,"straight"]]);
  const details=["pleated","tiered","asymmetric","draped","flowing"].filter(k=>shape.includes(k) ||
    (k==="flowing" && /flowy|fluid/.test(shape)));
  const structure=match(words(input.torsoConstruction,input.silhouette,input.fit,type),[
    [/unstructured|soft|flow|drap|fluid/,"soft"],[/structured|tailored|corset|blazer|trench|leather/,"structured"]]);
  const hemShape=words(input.hemShape ?? string(s.hemShape)) || null;
  const asymmetric=!!(details.includes("asymmetric") || /asym|diagonal/.test(hemShape??"") ||
    s.asymmetricHem===true || Math.abs(projection.tilt??0)>.018);
  const length=match(words(input.garmentLength ?? words(type,string(s.garmentLength) ?? string(s.targetRange) ??
    string(s.targetLength))),[[/micro crop/,"micro-cropped"],[/maxi|floor/,"maxi"],[/midi/,"midi"],
    [/mini/,"mini"],[/crop|ankle grazer/,"cropped"],[/\bwaist\b/,"waist"],[/\bhip\b/,"hip"],
    [/longline|long coat|long length/,"longline"],[/shorts/,"shorts"],[/full|ankle/,"full"],[/regular/,"regular"]]);
  const rise=lower ? match(words(input.waistRise ?? string(s.waistRise) ?? type),
    [[/\bhigh\b/,"high"],[/\bmid\b/,"mid"],[/\blow/,"low"]]) : null;
  const shoulder=words(input.shoulderConstruction ?? string(s.shoulderConstruction));
  const neckline=bottom ? null : match(words(input.neckline ?? string(s.neckline) ?? type),necks);
  const sleeveText=words(input.sleeveType ?? string(s.sleeveType) ?? string(s.strapType));
  const sleeve=bottom ? null : match(sleeveText==="oversized"?"oversized sleeve":sleeveText,sleeves) ??
    match(words(shoulder,type),sleeves) ?? match(words(input.sleeveLength ?? string(s.sleeveLength)),sleeves);
  const bare=["sleeveless","thin straps","wide straps"].includes(sleeve??"");
  const sleeveLength=bare ? "none" : bottom ? null : match(words(input.sleeveLength ?? string(s.sleeveLength),sleeveText,type),
    [[/elbow|three quarter|3\/4/,"elbow"],[/short sleeve|^short\b|^cap\b/,"short"],[/long sleeve|^long\b|full sleeve/,"long"]]);
  const sleeveVolume=bare ? 0 : ["puff","bell","balloon","oversized"].includes(sleeve??"") ? 1 :
    sleeve==="narrow" ? .15 : sleeve==="regular" ? .5 : null;
  const looseness=fit ? {bodycon:.05,fitted:.15,slim:.25,regular:.5,relaxed:.72,oversized:.94}[fit] : null;
  const bulky=/chunky|thick|padded|bulky|heavy knit|puffer/.test(words(input.material,type));
  const torsoVolume=bottom ? null : bulky ? .96 : cut==="boxy" ? .8 :
    !lower && structure==="soft" && looseness==null ? .68 : looseness;
  const flare=cut==="flared" || cut==="a-line" || cut==="peplum" || details.includes("tiered");
  const lowerVolume=!lower ? null : cut==="wide-leg" || flare ? .9 : details.includes("flowing") ? .82 :
    details.includes("pleated") ? .72 : cut==="tapered" ? .28 : cut==="straight" ? .5 : looseness;
  const opening=outer ? input.opening ?? match(words(string(s.opening),type),[
    [/partial/,"partial"],[/closed/,"closed"],[/open|shrug|bolero/,"open"]]) : null;
  const fields={length,...(bottom?{rise}:{neckline,sleeve,torsoVolume}),...(lower?{lowerVolume}:{}),
    ...(outer?{opening}:{}),structure};
  const missing=Object.entries(fields).filter(([,v])=>v==null).map(([k])=>k);
  const quality=Number.isFinite(input.evidenceQuality)?clamp(input.evidenceQuality!):.8;
  const confidence=Math.round(100*quality*(1-missing.length/Object.keys(fields).length));
  if (quality<.5) missing.push("weak recognition");
  if (projection.rejected) missing.push("unverified landmarks");
  const {spans,hemY,waistY,tilt}=projection;
  return {id:input.id,category:input.category,subtype:input.subtype,label:type || (top?"top":outer?"outer layer":bottom?"bottom":"one-piece"),
    fit,cut,details,structure,hemShape,asymmetric,flare,looseness,torsoVolume,lowerVolume,bulky,
    sleeve,sleeveLength,sleeveVolume,neckline,shoulder,opening,length,rise,spans,hemY,waistY,tilt,confidence,missing};
}
export type Shape = ReturnType<typeof describeShape>;
