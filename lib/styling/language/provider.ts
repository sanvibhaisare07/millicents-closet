import type { Aesthetic } from "../proportion.ts";

// Subjective readings are editable suggestions, never evidence about a garment.
export const goals={
  ease:["casual","elegant"],luxury:["classic","minimalist"],grown:["classic","feminine"],
  subtle:["feminine","minimalist"],model:["casual","streetwear"],clean:["minimalist","casual"],
  heritage:["classic","preppy"],scholar:["academic","vintage"],soft:["feminine","romantic"],
  nostalgia:["romantic","vintage"],focus:["minimalist","party"],tidy:["casual","classic"],
  moodboard:["classic","casual"],accent:[],other:[],
} satisfies Record<string,Aesthetic[]>;
export type Goal=keyof typeof goals;
type Prediction={model:string;goal:Goal;similarity:number;margin:number;elapsedMs:number};
type ObjectMap=Record<string,unknown>;
function exact(x:unknown,keys:string[]):x is ObjectMap {
  return !!x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
}
const finite=(x:unknown,min:number,max:number)=>typeof x==="number"&&Number.isFinite(x)&&x>=min&&x<=max;
export function prediction(x:unknown,model:string):Prediction {
  if(!exact(x,["model","goal","similarity","margin","elapsedMs"])||x.model!==model||
    typeof x.goal!=="string"||!Object.hasOwn(goals,x.goal)||!finite(x.similarity,-1,1)||
    !finite(x.margin,0,2)||!finite(x.elapsedMs,0,60000)) throw Error("Invalid prediction");
  return x as Prediction;
}

// A closed schema for the capabilities granted to this model. Unobserved fields
// must be null or empty. A provider cannot smuggle IDs, locks or free text through it.
const absent=["intent","explicitOccasion","inferredOccasion","formality","weather","layering"];
const empty=["colours","excludedColours","garments","hardExclusions","requiredReferences",
  "comfort","coverage","ambiguous","conflicts","clarifications","unsupported"];
export function project(raw:unknown,model:string) {
  const p=prediction(raw,model);
  return {version:1,signal:p,aesthetics:goals[p.goal],
    ...Object.fromEntries(absent.map(k=>[k,null])),...Object.fromEntries(empty.map(k=>[k,[]]))};
}
export function validateProposal(x:unknown,model:string) {
  if(!exact(x,["version","signal","aesthetics",...absent,...empty])||x.version!==1||
    !absent.every(k=>x[k]===null)||!empty.every(k=>Array.isArray(x[k])&&!x[k].length))
    throw Error("Invalid suggestion");
  const p=prediction(x.signal,model);
  if(!Array.isArray(x.aesthetics)||JSON.stringify(x.aesthetics)!==JSON.stringify(goals[p.goal])) throw Error("Unknown style");
  return p;
}

export interface StylistProvider {
  id:string;
  available:(signal:AbortSignal)=>Promise<boolean>;
  suggest:(text:string,signal:AbortSignal)=>Promise<unknown>;
  explain?:(facts:readonly string[],signal:AbortSignal)=>Promise<unknown>;
}
export const localProvider:StylistProvider={
  id:"fashion",
  async available(){return typeof fetch==="function";},
  async suggest(text,signal){
    const response=await fetch("/api/stylist",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({text}),signal,cache:"no-store"});
    if(!response.ok) throw Error("Unavailable");
    return response.json();
  },
};
export type Outcome={state:"ok"|"disabled"|"unavailable"|"invalid"|"timeout"|"cancelled";ms:number;signal?:Prediction};
export async function consult(text:string,provider?:StylistProvider,cancel?:AbortSignal,timeout=1100):Promise<Outcome> {
  if(!provider) return {state:"disabled",ms:0};
  const start=performance.now(),controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),timeout);
  const signal=cancel?AbortSignal.any([controller.signal,cancel]):controller.signal;
  const ms=()=>Math.round(performance.now()-start);
  try {
    signal.throwIfAborted();
    const data=await Promise.race([
      (async()=>{
        if(!await provider.available(signal)) throw Error("Unavailable");
        signal.throwIfAborted();
        return provider.suggest(text,signal);
      })(),
      new Promise<never>((_,reject)=>signal.addEventListener("abort",()=>reject(Error("Aborted")),{once:true})),
    ]);
    signal.throwIfAborted();
    try {return {state:"ok",ms:ms(),signal:validateProposal(data,provider.id)};}
    catch {return {state:"invalid",ms:ms()};}
  } catch {
    return {state:cancel?.aborted?"cancelled":signal.aborted?"timeout":"unavailable",ms:ms()};
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}
