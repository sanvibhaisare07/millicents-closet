import { evaluateStyling, type EvaluationOptions } from "../evaluate.ts";
import { weighted } from "../silhouette.ts";
import { compare, defaults, type GenerationOptions, type Plan } from "./input.ts";
import type { ShapeInput } from "../shape.ts";

export type Assessment=ReturnType<typeof evaluateStyling>;
export const generationVersion="wardrobe-7.6";

export function priorities(plan:Plan,o:GenerationOptions) {
  const r=plan.request,weights={...defaults};
  const contextWeights:EvaluationOptions["contextWeights"]={};
  if(typeof r.occasion==="object"?r.occasion.activity==="work":
      ["presentation","internship","interview","meeting","formal"].includes(r.occasion??"")) {
    weights.context+=20;
    contextWeights.occasionCompatibility=46;
  }
  if(r.weather || r.setting==="air-conditioned") {
    weights.context+=15;
    contextWeights.weatherCompatibility=44;
    contextWeights.comfortSuitability=18;
  }
  if(plan.preferences.aesthetics?.length) {
    weights.silhouette+=8;
    weights.context+=8;
    contextWeights.aestheticCompatibility=34;
  }
  if(plan.pins.size) { weights.colour+=6; weights.silhouette+=6; }
  const options:EvaluationOptions={request:r,profile:o.profile,contextWeights};
  return {weights:{...weights,...o.weights},options};
}

export function ranking(a:Assessment,weights:typeof defaults) {
  const context=a.contextual.overall;
  const confidence=weighted({style:a.status==="insufficient"?null:a.confidence,
    context:context==null?null:a.contextual.confidence},{style:1,context:1})??0;
  const components={colour:a.scores.colour,silhouette:a.scores.silhouette,
    context,feasibility:a.physicalFeasibility,confidence};
  const known=components.colour!=null || components.silhouette!=null || context!=null;
  const result=known?weighted(components,weights):null;
  return {components,score:result,confidence};
}

export function candidate(key:string,items:ShapeInput[],a:Assessment,plan:Plan,weights:typeof defaults) {
  const rank=ranking(a,weights);
  const free=items.filter(g=>!plan.pins.has(g.id));
  const visual=free.map(g=>{
    const s=a.silhouette.layers.find(l=>l.id===g.id)!;
    const c=a.colour.layers.find(l=>l.id===g.id)!;
    const palette=c.palette.map(x=>x.family+"/"+x.tone);
    const shape=[s.fit,s.cut,s.length,s.sleeve,s.opening].join("/");
    return {id:g.id,category:g.category,palette,shape,detail:JSON.stringify([g.category,s.label,shape,
      c.palette.map(x=>x.hex),c.pattern,s.rise,s.neckline,s.structure,g.material])};
  });
  const aesthetic=a.silhouette.context.detected;
  const core=visual.filter(g=>g.category!=="Outerwear").map(g=>g.detail);
  return {key,items,rank,visual,core:JSON.stringify(core),aesthetic,
    style:JSON.stringify(visual.map(v=>v.detail)),structure:items.map(g=>g.category).join("+"),
    ready:a.previewReadiness.available,utility:(rank.score??0)+(plan.preview==="prefer" && a.previewReadiness.available?6:0)};
}
export type Candidate=ReturnType<typeof candidate>;

function similarity(a:Candidate,b:Candidate) {
  let overlap=0,hues=0,shape=0;
  const size=Math.max(a.visual.length,b.visual.length,1);
  for(const piece of a.visual) {
    const other=b.visual.find(g=>g.category===piece.category);
    if(!other) continue;
    if(other.id===piece.id) overlap++;
    if(other.palette.some(v=>piece.palette.includes(v))) hues++;
    if(other.shape===piece.shape && piece.shape!=="////") shape++;
  }
  const shared=overlap/size;
  const similarity=.58*shared+.16*hues/size+.13*shape/size+
    (a.aesthetic && a.aesthetic===b.aesthetic ? .07 : 0)+(a.structure===b.structure ? .06 : 0);
  return {shared,similarity};
}
export function diversify(pool:Candidate[],count:number,strength=.65) {
  const sorted=pool.slice().sort((a,b)=>b.utility-a.utility || compare(a.key,b.key));
  const winners:{candidate:Candidate;diversity:{similarity:number;shared:number;penalty:number;selectionScore:number}}[]=[];
  const seen=new Set<string>(),styles=new Set<string>(),cores=new Set<string>();
  const max=new Map<Candidate,{similarity:number;shared:number}>();
  while(winners.length<count) {
    let pick:typeof winners[number]|undefined;
    const last=winners.at(-1)?.candidate;
    for(const c of sorted) {
      if(seen.has(c.key)) continue;
      if(strength && (styles.has(c.style) || (c.core!=="[]" && cores.has(c.core)))) continue;
      // Never let novelty overcome a large absolute quality deficit.
      if(strength && c.utility<sorted[0].utility-14) break;
      const prev=max.get(c)??{similarity:0,shared:0};
      const near=last?similarity(c,last):prev;
      const closest={similarity:Math.max(prev.similarity,near.similarity),shared:Math.max(prev.shared,near.shared)};
      max.set(c,closest);
      const penalty=Math.round(100*strength*17*closest.similarity)/100;
      const selectionScore=c.utility-penalty;
      if(!pick || selectionScore>pick.diversity.selectionScore)
        pick={candidate:c,diversity:{...closest,penalty,selectionScore}};
    }
    if(!pick) break;
    winners.push(pick);
    seen.add(pick.candidate.key);styles.add(pick.candidate.style);cores.add(pick.candidate.core);
  }
  return winners;
}
