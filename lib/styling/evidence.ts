import taxonomy from "../fitting/taxonomy.json" with {type:"json"};
import { garmentCategories } from "../studio/outfits.ts";
import { describeColour, deltaE, type Colour } from "./colour.ts";
import { prepareGarment } from "./garment.ts";
import { orderedSelection } from "./selection.ts";
import { describeShape, type ShapeInput } from "./shape.ts";
import { bandPosition, hemPosition } from "./proportion.ts";
import type { Coverage } from "./request.ts";

export const normal=(s:string)=>s.trim().toLowerCase().replace(/[-_]+/g," ").replace(/\s+/g," ");
export const evidence=(items:readonly ShapeInput[])=>orderedSelection(items).map(item=>({
  item,shape:describeShape(item),colour:prepareGarment(item),weak:(item.evidenceQuality??.8)<.5,
}));
export type Look=ReturnType<typeof evidence>;
export type Piece=Look[number];
export const upper=(p:Piece)=>p.item.category!=="Bottoms";
export function shade(c:Colour,target:string) {
  const key=normal(target);
  if(key==="neutral") return c.neutral || c.nearNeutral;
  if(key===normal(c.name) || key===normal(c.family)) return true;
  const ref=describeColour(target);
  return !!ref && (ref.name===c.name || deltaE(c.lab,ref.lab)<8);
}
export function subtype(label:string,target:string) {
  const word=(s:string)=>normal(s).replace(/\b(skirt|dress|jacket|shirt|top|coat|blouse|sweater|vest)(?:es|s)\b/g,"$1");
  return (" "+word(label)+" ").includes(" "+word(target)+" ");
}
export function possibleCategories(target:string) {
  return garmentCategories.filter(c=>Object.values(taxonomy[c]).flat().some(s=>subtype(s,target)));
}
export function covers(look:Look,rule:Coverage):boolean|null {
  const base=look.find(p=>p.item.category==="Tops")??look.find(p=>p.item.category==="Dresses");
  const lower=look.find(p=>["Dresses","Bottoms"].includes(p.item.category));
  if(rule==="full-length") {
    if(!lower || lower.weak || !lower.shape.length) return null;
    return ["full","maxi"].includes(lower.shape.length);
  }
  if(!base || base.weak) return null;
  const s=base.shape;
  if(rule==="no-midriff") {
    if (!lower || lower.weak) return null;
    if (lower.item.category==="Dresses") return /cut.out|overall|dungaree/.test(lower.shape.label)?null:true;
    const hem=hemPosition(s),band=bandPosition(lower.shape);
    if (hem==null || band==null || s.asymmetric) return null;
    return hem>=band;
  }
  if(rule==="long-sleeves") return s.sleeveLength?s.sleeveLength==="long":null;
  if(/off.shoulder|cold.shoulder|one.shoulder|strapless|halter|asymmetr/.test([s.neckline,s.shoulder,s.sleeve].join(" "))) return false;
  return s.sleeveLength?s.sleeveLength!=="none":null;
}
