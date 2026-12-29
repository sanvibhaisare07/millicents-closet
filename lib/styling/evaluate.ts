import { evaluateContext, type ContextOptions } from "./context.ts";
import type { GarmentIntelligence } from "../studio/garment-intelligence.ts";
import type { FittingStatus } from "../fitting/contract.ts";
import { evaluateCompatibility } from "./compatibility.ts";
import { evaluateSilhouette, weighted, type SilhouetteOptions } from "./silhouette.ts";
import { shapeFromIntelligence, type ShapeInput } from "./shape.ts";

export interface EvaluationOptions extends SilhouetteOptions, ContextOptions {
  colourWeights?:Parameters<typeof evaluateCompatibility>[1];
  moduleWeights?:Partial<Record<"colour"|"silhouette",number>>;
}

// Colour already includes pattern. Shape already includes proportion and layering.
// Only independent module totals enter the combined score.
export function evaluateStyling(items: readonly ShapeInput[],options: EvaluationOptions={}) {
  const colour=evaluateCompatibility(items,options.colourWeights);
  const silhouette=evaluateSilhouette(items,options);
  const weights={colour:1,silhouette:1,...options.moduleWeights};
  const scores={colour:colour.status==="insufficient"?null:colour.overall,
    silhouette:silhouette.status==="insufficient"?null:silhouette.overall};
  const overall=weighted(scores,weights);
  const confidence=weighted({colour:colour.confidence,silhouette:silhouette.confidence},weights)??0;
  const {context,previewReadiness,physicalFeasibility,constructionWarnings,suggestedAdjustments}=silhouette;
  const patternWarnings=colour.competingPrints.map(pair=>pair.message);
  const explanation=[...patternWarnings,colour.explanation,silhouette.explanation].filter((t,i,all)=>
    all.indexOf(t)===i && (i<patternWarnings.length || !patternWarnings.some(p=>t.includes(p))));
  if (patternWarnings.length && colour.positiveFactors.length) explanation.push(colour.positiveFactors[0]);
  // Context is a separate axis. The legacy aesthetic total never receives the same style bonus twice.
  const contextual=evaluateContext(items,options);
  const mayRecommend=contextual.eligibility==="eligible" && !contextual.requiresResolution;
  if (contextual.explanation) explanation.unshift(contextual.explanation);
  return {scoringVersion:"styling-7.5",contextual,eligibility:contextual.eligibility,mayRecommend,scores,weights,overall:overall??50,confidence,
    status:overall==null?"insufficient":[colour,silhouette].every(m=>m.status==="scored")?"scored":"partial",
    colour,silhouette,context,previewReadiness,physicalFeasibility,constructionWarnings,suggestedAdjustments,
    positiveFactors:[...colour.positiveFactors,...silhouette.positiveFactors],
    potentialConflicts:[...colour.potentialConflicts,...silhouette.potentialConflicts],
    missing:[...colour.missing,...silhouette.missing],
    reviewPrints:patternWarnings.length>0,explanation:explanation.join(" ")};
}

export function evaluateWardrobeStyling(selection:readonly {
  intelligence:GarmentIntelligence; fitting?:FittingStatus; warnings?:readonly string[];
}[],options?:EvaluationOptions) {
  return evaluateStyling(selection.map(g=>shapeFromIntelligence(g.intelligence,g.fitting,g.warnings)),options);
}
