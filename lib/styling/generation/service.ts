import type { GarmentCategory,SelectedGarmentLayers } from "../../studio/outfits.ts";
import { evaluationCache } from "./cache.ts";
import { prepare,type GenerationOptions,type WardrobeEntry,type Plan,type Problem } from "./input.ts";
import { candidate,diversify,generationVersion,priorities,type Assessment,type Candidate } from "./rank.ts";
import { search } from "./search.ts";

function recommendation(pick:ReturnType<typeof diversify>[number],a:Assessment,plan:Plan,o:GenerationOptions,position:number) {
  const c=pick.candidate, context=a.contextual, readiness=a.previewReadiness;
  const unresolved=readiness.layers.filter(l=>["failed","unavailable","unsupported"].includes(l.status));
  const pending=readiness.layers.filter(l=>["queued","idle","fitting"].includes(l.status));
  const unknown=readiness.layers.filter(l=>l.status==="unknown" || (l.status==="ready" && !l.available));
  const preview={...readiness,partial:!readiness.available && readiness.layers.some(l=>l.available),
    unresolved:unresolved.map(l=>l.id),needsWork:pending.map(l=>l.id),uncertain:unknown.map(l=>l.id)};
  const layers=c.items.map((g,i)=>({id:g.id,role:g.category,subtype:g.subtype,order:i,
    asset:readiness.layers[i].available?g.fitting?.asset:undefined,
    opening:a.silhouette.layers[i].opening,preview:readiness.layers[i]}));
  const selection:SelectedGarmentLayers=Object.fromEntries(layers.map(l=>[l.role,l.id]));
  const labels=a.silhouette.layers;
  const locked=labels.filter(l=>plan.pins.has(l.id)).map(l=>l.label);
  const change=labels.find(l=>l.category===o.replace);
  const checks:string[]=[];
  if(locked.length) checks.push("Keeps the required "+locked.join(" and ")+".");
  if(plan.constraints.excludedSubtypes?.length) checks.push("Avoids "+plan.constraints.excludedSubtypes.join(" and ")+".");
  if(plan.constraints.excludedColours?.length) checks.push("Avoids "+plan.constraints.excludedColours.join(" and ")+" in the recorded palette.");
  if(plan.constraints.excludedCategories?.length) checks.push("Excludes "+plan.constraints.excludedCategories.join(" and ")+".");
  if(o.removeOuterwear) checks.push("Reassessed without the outer layer.");
  if(change) {
    const previous=plan.current.find(g=>g.category===o.replace)!;
    const reason=o.change==="lighter"?" with lower estimated warmth":o.change==="more-formal"?
      " with a higher estimated formality range":o.change==="solid"?" with a solid pattern":"";
    checks.push("Replaces the "+(previous.subtype??previous.category).toLowerCase()+" with the "+change.label+reason+".");
  }
  const limitations:string[]=[];
  for(const [i,l] of readiness.layers.entries()) if(!l.available)
    limitations.push("Preview unavailable for the "+labels[i].label+" ("+l.status+").");
  if(c.rank.confidence<50) limitations.push("Limited metadata reduces confidence.");
  const adjustments=[...new Set([...a.suggestedAdjustments,...context.suggestedAdjustments])];
  const factors=[...new Set([...context.positiveFactors,...a.positiveFactors])];
  const conflicts=[...new Set([...context.potentialConflicts,...a.potentialConflicts,...a.constructionWarnings])];
  const contextNotes=[...context.potentialConflicts,...context.positiveFactors]
    .filter(note=>!a.explanation.includes(note));
  const explanation=[...checks,a.explanation,...contextNotes,...limitations,adjustments[0]].filter(Boolean).join(" ");
  return {generationVersion,scoringVersion:a.scoringVersion,id:c.key,position,
    garmentIds:layers.map(l=>l.id),selection,layers,structure:c.structure,
    composition:{...a.silhouette.layout,waistRelation:a.silhouette.waistRelation,tuck:a.silhouette.tuck},
    rankingScore:c.rank.score!,components:c.rank.components,confidence:c.rank.confidence,
    preview,diversity:pick.diversity,eligibility:a.eligibility,assessment:a,
    explanation,positiveFactors:factors,potentialConflicts:conflicts,suggestedAdjustments:adjustments,
    missing:{garments:a.missing,context:context.missing}};
}
export type Recommendation=ReturnType<typeof recommendation>;

function limitReason(plan:Plan,o:GenerationOptions,exhaustive:boolean):Problem {
  if(!exhaustive) return {kind:"search-limit",message:"No eligible result in this sample.",action:"Increase the search budget."};
  const excluded=plan.exclusions.flatMap(g=>g.reasons);
  if(excluded.some(f=>f.kind==="preview"))
    return {kind:"preview",message:"No complete preview-ready match.",action:"Review fitting availability or explicitly allow partial previews."};
  if(o.replace) return {kind:"replacement",message:"No suitable change preserves the other layers.",action:"Try another replacement requirement."};
  if(excluded.some(f=>f.kind==="uncertain"))
    return {kind:"uncertain",message:"Unconfirmed wardrobe properties limit the selection.",action:"Confirm the flagged garment details."};
  const categories=plan.inventory.map(g=>g.category);
  if(!categories.includes("Dresses") && !(categories.includes("Tops") && categories.includes("Bottoms")))
    return {kind:"structure",message:"No complete base outfit in the available wardrobe.",action:"Add a one-piece or the missing separate."};
  return {kind:"insufficient-options",message:"No complete outfit meets these requirements.",action:"Check restrictions and locked roles."};
}

export function createOutfitService(cacheCapacity=1200) {
  const cache=evaluationCache(cacheCapacity);
  function generate(entries:readonly WardrobeEntry[],o:GenerationOptions={}) {
    const start=performance.now();
    const ms=(elapsed:number)=>Math.round(elapsed*100)/100;
    try {
      const plan=prepare(entries,o);
      const {weights,options}=priorities(plan,o);
      const pool=search(plan,o);
      const session=cache.session(plan,options);
      const generated=performance.now();
      const rejected=new Map<string,{reason:Problem;count:number}>();
      function reject(reason:Problem) {
        const key=JSON.stringify([reason.kind,reason.field,reason.message]);
        const group=rejected.get(key);
        if(group) group.count++; else rejected.set(key,{reason,count:1});
      }
      const accepted:Candidate[]=[];
      for(const {key,items} of pool.candidates) {
        const result=session.evaluate(items);
        if(!result.mayRecommend) {
          reject(result.contextual.violations[0]??result.contextual.uncertain[0]??result.contextual.conflicts[0]);
          continue;
        }
        if(plan.preview==="require" && !result.previewReadiness.available) {
          reject({kind:"preview",message:"Missing fitted layer.",action:"Check preview readiness."});
          continue;
        }
        const row=candidate(key,items,result,plan,weights);
        if(row.rank.score==null) {
          reject({kind:"uncertain",message:"Too little applicable scoring evidence.",action:"Confirm garment details or review weights."});
          continue;
        }
        accepted.push(row);
      }
      const evaluated=performance.now();
      const {hits,misses}=session.stats;
      const picks=diversify(accepted,plan.count,o.diversity);
      const recommendations=picks.map((pick,i)=>structuredClone(
        recommendation(pick,session.evaluate(pick.candidate.items),plan,o,i+1)));
      const issues=plan.conflicts.slice();
      if(!recommendations.length && !issues.length) {
        if(!pool.exhaustive || !rejected.size) issues.push(limitReason(plan,o,pool.exhaustive));
        for(const row of rejected.values()) issues.push(row.reason);
      }
      const flags:string[]=[];
      if(recommendations.length && recommendations.every(r=>!r.preview.available)) flags.push("no-ready-preview");
      if(recommendations.length && recommendations.every(r=>(r.components.context??100)<55)) flags.push("weak-context");
      if(!pool.exhaustive) flags.push("approximate");
      return {generationVersion,status:recommendations.length?"ok" as const:"limited" as const,flags,
        recommendations,conflicts:issues,exclusions:plan.exclusions,rejections:[...rejected.values()],
        diagnostics:{wardrobe:plan.total,eligible:plan.eligible,space:pool.space,considered:pool.candidates.length,
          rejected:pool.candidates.length-accepted.length,skipped:pool.skipped,returned:recommendations.length,
          strategy:pool.strategy,exhaustive:pool.exhaustive,weights,previewPolicy:plan.preview,
          cache:{hits,misses,size:cache.size()},generationMs:ms(generated-start),evaluationMs:ms(evaluated-generated),
          rankingMs:ms(performance.now()-evaluated),totalMs:ms(performance.now()-start)}};
    } catch(error) {
      if(!(error instanceof Error)) throw error;
      const message=error instanceof RangeError || /style profile/.test(error.message)?error.message:"Invalid wardrobe or request data.";
      const conflict:Problem={kind:"invalid",message,action:"Check the typed request and wardrobe metadata."};
      return {generationVersion,status:"invalid" as const,flags:[],recommendations:[] as Recommendation[],
        conflicts:[conflict],exclusions:[],rejections:[],diagnostics:null};
    }
  }
  function complete(entries:readonly WardrobeEntry[],selected:SelectedGarmentLayers,o:GenerationOptions={}) {
    return generate(entries,{...o,selected,mode:"complete"});
  }
  function replace(entries:readonly WardrobeEntry[],selected:SelectedGarmentLayers,role:GarmentCategory,o:GenerationOptions={}) {
    return generate(entries,{...o,selected,replace:role,mode:"replace"});
  }
  return {generate,complete,replace,clearCache:cache.clear,explain:(r:Recommendation)=>r.explanation,
    preview:(r:Recommendation)=>r.preview};
}
export type GenerationResult=ReturnType<ReturnType<typeof createOutfitService>["generate"]>;
