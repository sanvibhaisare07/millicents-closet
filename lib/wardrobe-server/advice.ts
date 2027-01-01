import type { WardrobeGarment } from "../studio/wardrobe-contract.ts";
import type { Recommendation } from "../styling/generation/service.ts";
import type { GenerationOptions } from "../styling/generation/input.ts";

// Use actual rendered layers and their ranked evidence. Never interpret the name as a fit claim.
export function advice(look:Recommendation,first:Recommendation,saved:Map<string,WardrobeGarment>,options:GenerationOptions) {
  const name=(id:string)=>saved.get(id)?.name||look.layers.find(l=>l.id===id)?.subtype||"selected piece";
  const names=look.layers.map(l=>name(l.id));
  if(!names.length)return "";
  const notes:string[]=[];
  const {colour,contextual, silhouette}=look.assessment;
  const pinned=look.layers.filter(l=>options.request?.constraints?.requiredIds?.includes(l.id));
  const list=(items:string[])=>new Intl.ListFormat("en",{type:"conjunction"}).format(items);
  const added=look.layers.filter(l=>!first.garmentIds.includes(l.id));
  const removed=first.layers.filter(l=>!look.garmentIds.includes(l.id));
  const common=look.layers.filter(l=>first.garmentIds.includes(l.id));
  if(look!==first){
    if(added.length&&removed.length)
      notes.push("For a different take, swap the "+list(removed.map(l=>name(l.id)))+" for the "+list(added.map(l=>name(l.id)))+".");
    else if(added.length)notes.push("This version adds the "+list(added.map(l=>name(l.id)))+".");
    else if(removed.length)notes.push("This time, leave off the "+list(removed.map(l=>name(l.id)))+".");
    if(common.length)notes.push("Keep the "+list(common.map(l=>name(l.id)))+" in place.");
  } else if(options.change==="lighter"&&options.replace){
    const replacement=look.layers.find(l=>l.role===options.replace);
    if(replacement)notes.push("I’d try the "+name(replacement.id)+" here. Its estimated warmth is lower than the previous layer’s.");
  } else if(pinned.length&&pinned.length<names.length){
    notes.push("Keep the "+list(pinned.map(l=>name(l.id)))+" and pair it with the "+
      list(look.layers.filter(l=>!pinned.includes(l)).map(l=>name(l.id)))+".");
  } else notes.push((names.length===1?"I’d start with the ":"I’d bring together the ")+list(names)+".");
  const shades=colour.layers.map(l=>l.palette[0]).filter(c=>c&&c.confidence>=.5);
  const pop=shades.filter(c=>!c.neutral&&!c.nearNeutral);
  const outer=look.layers.find(l=>l.role==="Outerwear");
  const print=colour.layers.find(l=>!["unknown","mixed","solid"].includes(l.pattern));
  if(contextual.climate.removable&&outer)
    notes.push("You can take off the "+name(outer.id)+" when you move indoors.");
  else if(options.request?.aesthetics?.length&&contextual.aestheticCompatibility!=null&&contextual.aestheticCompatibility<45)
    notes.push("The wardrobe only hints at that style. Try another aesthetic for a closer match.");
  else if(options.request?.preferences?.accent&&pop.length!==1)
    notes.push("This is a loose take on the accent. The main colours don’t show a single clear highlight.");
  else if(pop.length===1&&shades.length>1&&shades.length===names.length)
    notes.push("The neutrals let "+pop[0].name.toLowerCase()+" stand out.");
  else if(print&&colour.layers.some(l=>l.pattern==="solid"))
    notes.push("The solid fabric gives the "+print.pattern+" pattern room to stand out.");
  else if(shades.length===names.length&&shades.length>1&&!pop.length)
    notes.push("The neutral shades keep the combination understated.");
  else if(silhouette.positiveFactors.length) notes.push(silhouette.positiveFactors[0]);
  else if(look.confidence<50)notes.push("Some details are unconfirmed, so check the preview before deciding.");
  return notes.join(" ");
}
