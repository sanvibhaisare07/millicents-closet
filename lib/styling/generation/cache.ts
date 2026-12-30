import { evaluateStyling, type EvaluationOptions } from "../evaluate.ts";
import { generationVersion,type Assessment } from "./rank.ts";
import type { Plan } from "./input.ts";
import type { ShapeInput } from "../shape.ts";

// Per-service, in-memory only. Intern layer revisions so bulky landmark records
// are represented by a small token in each whole-outfit key.
export function evaluationCache(capacity=1200) {
  if(!Number.isInteger(capacity)||capacity<0||capacity>10000) throw new RangeError("Invalid cache size.");
  const layers=new Map<string,{fingerprint:string;token:number}>();
  const records=new Map<string,Assessment>();
  let serial=0;
  function session(plan:Plan,options:EvaluationOptions) {
    const versions=new Map<string,number>();
    const scope=JSON.stringify([generationVersion,"styling-7.5",options]);
    for(const g of plan.inventory) {
      const fingerprint=JSON.stringify([plan.revisions.get(g.id),g]);
      const previous=layers.get(g.id);
      const token=previous?.fingerprint===fingerprint?previous.token:++serial;
      layers.delete(g.id);
      layers.set(g.id,{fingerprint,token});
      versions.set(g.id,token);
      if(layers.size>Math.max(512,capacity)) layers.delete(layers.keys().next().value!);
    }
    const stats={hits:0,misses:0};
    function evaluate(items:ShapeInput[]) {
      const key=scope+"|"+items.map(g=>versions.get(g.id)).join(",");
      const hit=records.get(key);
      if(hit) {
        stats.hits++;
        records.delete(key); records.set(key,hit);
        return hit;
      }
      stats.misses++;
      const result=evaluateStyling(items,options);
      if(capacity) {
        records.set(key,result);
        if(records.size>capacity) records.delete(records.keys().next().value!);
      }
      return result;
    }
    return {evaluate,stats};
  }
  return {session,clear(){layers.clear();records.clear();},size:()=>records.size};
}
