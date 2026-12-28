import { orderedSelection } from "./selection.ts";
import { describeShape, type ShapeInput } from "./shape.ts";
import { layering, previewReadiness } from "./layering.ts";
import { proportions, stylingContext, type Aesthetic, type Notes } from "./proportion.ts";

export const silhouetteWeights=Object.freeze({
  proportionBalance:20,lengthCompatibility:20,volumeCompatibility:20,
  necklineCompatibility:9,sleeveCompatibility:9,layeringCompatibility:10,aestheticCoherence:12,
});
export interface SilhouetteOptions {
  context?:Aesthetic;
  weights?:Partial<Record<keyof typeof silhouetteWeights,number>>;
}

export function weighted<T extends string>(values:Record<T,number|null>,weights:Record<T,number>) {
  let sum=0,total=0,enabled=false;
  for (const k of Object.keys(values) as T[]) {
    const n=weights[k], value=values[k];
    if (!Number.isFinite(n) || n<0) throw new RangeError("Invalid styling weight");
    if (n>0) enabled=true;
    if (value!=null) { sum+=n*value; total+=n; }
  }
  if (!enabled || !Number.isFinite(sum) || !Number.isFinite(total)) throw new RangeError("Invalid styling weights");
  return total?Math.round(sum/total):null;
}

export function evaluateSilhouette(items:readonly ShapeInput[],options:SilhouetteOptions={}) {
  const selection=orderedSelection(items), layers=selection.map(describeShape);
  const notes:Notes={positiveFactors:[],potentialConflicts:[],suggestedAdjustments:[]};
  const context=stylingContext(layers,options.context);
  const proportionsResult=proportions(layers,notes), layout=layering(layers,notes);
  const {proportionBalance,volumeCompatibility,waistRelation,overlap,tuck}=proportionsResult;
  const {necklineCompatibility,sleeveCompatibility,layeringCompatibility,physicalFeasibility,constructionWarnings}=layout;
  const lengthCompatibility=weighted({inner:proportionsResult.lengthCompatibility,outer:layout.outerLength},{inner:1,outer:1});
  if (context.context && context.aligned.length>=2)
    notes.positiveFactors.push("The "+context.aligned.join(" and ")+" cues support a "+context.context+" direction.");
  const scores={proportionBalance,lengthCompatibility,volumeCompatibility,necklineCompatibility,
    sleeveCompatibility,layeringCompatibility,aestheticCoherence:context.score};
  const weights={...silhouetteWeights,...options.weights};
  const overall=weighted(scores,weights);
  const missing=layers.flatMap(g=>g.missing.map(field=>({id:g.id,field})));
  const confidence=overall==null?0:Math.round(layers.reduce((s,l)=>s+l.confidence,0)/layers.length);
  const explanation=[notes.positiveFactors[0],notes.potentialConflicts[0],constructionWarnings[0]]
    .filter(Boolean).join(" ") || (overall==null?
      "Too little comparable shape evidence for "+layers.map(l=>l.label).join(" and ")+".":
      "Shape evidence for "+layers.map(l=>l.label).join(" and ")+" is limited to "+
      Object.entries(scores).filter(([,v])=>v!=null).map(([k])=>k.replace(/[A-Z]/g,m=>" "+m.toLowerCase())).join(", ")+".");
  return {scoringVersion:"silhouette-7.4",overall:overall??50,status:overall==null?"insufficient":missing.length?"partial":"scored",
    weights,...scores,...notes,explanation,confidence,missing,context,layout,physicalFeasibility,constructionWarnings,
    previewReadiness:previewReadiness(selection),waistRelation,overlap,tuck,layers};
}
