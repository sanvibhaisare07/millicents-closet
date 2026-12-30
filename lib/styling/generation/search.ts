import { garmentCategories, type GarmentCategory as Role } from "../../studio/outfits.ts";
import { possibleCategories,subtype } from "../evidence.ts";
import { orderedSelection } from "../selection.ts";
import type { ShapeInput } from "../shape.ts";
import type { GenerationOptions,Plan } from "./input.ts";

export function signature(items:readonly ShapeInput[]) {
  return JSON.stringify(orderedSelection(items).map(g=>[g.category,g.id]));
}
type Block={roles:Role[];pool:ShapeInput[][];size:number;quota:number};
function blocks(plan:Plan,o:GenerationOptions) {
  const result:Block[]=[];
  if(plan.conflicts.length) return result;
  const required=new Set(plan.constraints.requiredCategories);
  for(const g of plan.inventory) if(plan.pins.has(g.id)) required.add(g.category);
  const demands=(plan.constraints.requiredSubtypes??[]).map(name=>({name,roles:possibleCategories(name)}));
  const templates:Role[][]=[["Tops","Bottoms"],["Dresses"]];
  // Keep the optional bib combination when requested, without treating any dress as a top.
  if(required.has("Tops") && required.has("Dresses")) templates.push(["Tops","Dresses"]);
  for(const base of templates) for(const layered of [false,true]) {
    const roles:Role[]=layered?[...base,"Outerwear"]:base;
    if([...required].some(role=>!roles.includes(role))) continue;
    if(o.replace && garmentCategories.some(role=>roles.includes(role)!==Boolean(plan.selected[role] &&
      !(role==="Outerwear" && o.removeOuterwear)))) continue;
    if(demands.some(d=>d.roles.length && !d.roles.some(role=>roles.includes(role)))) continue;
    const pool=roles.map(role=>plan.groups[role].filter(g=>{
      if(role==="Dresses" && roles.includes("Tops")) {
        if(!plan.groups.Tops.length) return false;
        try { orderedSelection([g,plan.groups.Tops[0]]); }
        catch { return false; }
      }
      return demands.every(d=>d.roles.length!==1 || d.roles[0]!==role || !g.subtype || subtype(g.subtype,d.name));
    }));
    const size=pool.reduce((n,group)=>n*group.length,1);
    if(size) result.push({roles,pool,size,quota:0});
  }
  return result;
}

function coprimeStride(n:number) {
  function gcd(a:number,b:number):number {return b?gcd(b,a%b):a;}
  let stride=Math.max(1,Math.floor(.61803398875*n));
  while(gcd(stride,n)!==1) stride++;
  return stride;
}

export function search(plan:Plan,o:GenerationOptions) {
  const groups=blocks(plan,o);
  const space=groups.reduce((n,b)=>n+b.size,0);
  const bound=o.budget??900;
  const limit=o.search==="exhaustive"?space:Math.min(space,bound);
  if(limit>100000) throw new RangeError("Explicit exhaustive search is too large. Use bounded search.");
  // Allocate across structures using square roots so smaller dress pools still get a share.
  for(let remaining=limit;remaining>0;) {
    const open=groups.filter(b=>b.quota<b.size);
    const sum=open.reduce((s,b)=>s+Math.sqrt(b.size),0), start=remaining;
    for(const b of open) {
      const n=Math.min(remaining,b.size-b.quota,Math.max(1,Math.floor(start*Math.sqrt(b.size)/sum)));
      b.quota+=n;
      remaining-=n;
    }
  }
  const skip=new Set(o.skipSignatures??[]);
  if(plan.mode==="alternative" && plan.current.length) skip.add(signature(plan.current));
  const candidates:{key:string;items:ShapeInput[]}[]=[];
  let skipped=0;
  for(const {pool,quota,size} of groups) {
    const stride=quota<size?coprimeStride(size):1;
    for(let i=0;i<quota;i++) {
      let index=i*stride%size;
      const items=pool.map(group=>{
        const item=group[index%group.length];
        index=Math.floor(index/group.length);
        return item;
      });
      const key=signature(items);
      if(skip.has(key)) skipped++;
      else candidates.push({key,items});
    }
  }
  return {candidates,space,skipped,exhaustive:space===limit,strategy:space===limit?"exhaustive":"stratified"};
}
