import { stylingContext } from "./proportion.ts";
import { evidence, covers, normal, possibleCategories, shade, subtype, type Look } from "./evidence.ts";
import { emptyProfile,validateProfile } from "./profile.ts";
import type { Constraints, StyleProfile, StylingRequest } from "./request.ts";

export type ConflictKind="contradiction"|"hard-vs-soft"|"unavailable"|"insufficient-options"|"uncertain"|"violation"|"compromise";
export interface Conflict { kind:ConflictKind; field:string; message:string; action:string; id?:string }

export function resolveContext(request:StylingRequest={},profile:StyleProfile=emptyProfile()) {
  validateProfile(profile);
  const preferences={...profile.preferences,...request.preferences};
  if(request.aesthetics) preferences.aesthetics=request.aesthetics;
  const temporary=request.constraints??{};
  validateProfile({version:1,preferences,constraints:temporary});
  const constraints:Constraints={};
  for(const k of new Set([...Object.keys(profile.constraints),...Object.keys(temporary)]) as Set<keyof Constraints>){
    const a=profile.constraints[k],b=temporary[k];
    if(k==="noCrops" || k==="noSleeveless") constraints[k]=!!(a||b);
    else Object.assign(constraints,{[k]:[...new Set([...(Array.isArray(a)?a:[]),...(Array.isArray(b)?b:[])])]});
  }
  return {preferences,constraints};
}

export function eligibility(look:Look, request:StylingRequest={}, profile?:StyleProfile) {
  const {preferences:p,constraints:c}=resolveContext(request,profile);
  const conflicts:Conflict[]=[];
  function issue(kind:ConflictKind,field:string,message:string,id?:string) {
    const action={contradiction:"Resolve the conflicting requirements before selecting an outfit.",
      "hard-vs-soft":"Keep the restriction or explicitly edit it before applying this preference.",
      unavailable:"Choose an available garment or revise the required ID.",
      "insufficient-options":"Check the available wardrobe or change the requirement.",
      uncertain:"Confirm the missing or uncertain garment property.",
      violation:"Change the selection to meet the requirement.",compromise:"Review this trade-off."}[kind];
    conflicts.push({kind,field,message,action,id});
  }
  const inventory=request.inventory;
  const banned=(s:string)=>c.excludedSubtypes?.some(t=>subtype(s,t));
  const categoryBanned=(s:string)=>{
    const cats=possibleCategories(s);
    return cats.length && cats.every(k=>c.excludedCategories?.includes(k));
  };
  const requiredSlots=new Map<string,string>();
  for(const id of c.requiredIds??[]) {
    const item=look.find(g=>g.item.id===id)?.item??inventory?.find(g=>g.id===id);
    const excludedType=c.excludedSubtypes?.find(t=>item?.subtype && subtype(item.subtype,t));
    if(excludedType)
      issue("contradiction","requiredIds","The required "+item!.subtype+" conflicts with the "+excludedType+" exclusion. Choose another garment or remove that exclusion.",id);
    else if(c.excludedIds?.includes(id) || (item && c.excludedCategories?.includes(item.category)))
      issue("contradiction","requiredIds","A required garment is explicitly excluded.",id);
    if(item) {
      if(requiredSlots.has(item.category))
        issue("contradiction","requiredIds","Two required garments occupy the same "+item.category+" slot.",id);
      requiredSlots.set(item.category,id);
      if(!look.some(g=>g.item.id===id)) {
        const candidate=evidence([item])[0];
        if(!candidate.weak && ((c.noCrops && item.category==="Tops" && candidate.shape.length?.includes("crop")) ||
          (c.noSleeveless && candidate.shape.sleeveLength==="none") ||
          c.excludedColours?.some(n=>candidate.colour.palette.some(x=>x.confidence>=.5 && shade(x,n)))))
          issue("contradiction","requiredIds","A required garment conflicts with a clothing or colour exclusion.",id);
      }
    }
    if (inventory && !inventory.some(g=>g.id===id)) issue("unavailable","requiredIds","The required garment is absent from the supplied wardrobe.",id);
    else if(!look.some(g=>g.item.id===id)) issue("violation","requiredIds","The selection omits a required garment.",id);
  }
  if (requiredSlots.has("Dresses") && requiredSlots.has("Bottoms"))
    issue("contradiction","requiredIds","A required one-piece replaces the required bottom.");
  for(const k of c.requiredCategories??[]) {
    if(c.excludedCategories?.includes(k) || (k==="Bottoms" && c.requiredCategories?.includes("Dresses")))
      issue("contradiction","category",k+" conflicts with another required or excluded slot.");
    if(inventory && !inventory.some(i=>i.category===k)) issue("insufficient-options","category","No "+k+" in the supplied inventory.");
    const slot=look.find(g=>g.item.category===k);
    if(!slot) issue("violation","category",k+" must be included.");
    else if(slot.weak) issue("uncertain","category","Confirm the "+k+" category.",slot.item.id);
  }
  for(const name of c.requiredSubtypes??[]) {
    if(banned(name) || categoryBanned(name) || (c.noCrops && /crop/.test(normal(name))) ||
       (c.noSleeveless && /sleeveless|camisole|tank top/.test(normal(name))))
      issue("contradiction","subtype","The required "+name+" conflicts with an exclusion.");
    const cats=possibleCategories(name);
    const matches=look.filter(g=>!cats.length || cats.includes(g.item.category));
    if(!matches.some(g=>!g.weak && subtype(g.item.subtype??"",name))) {
      const unknown=matches.some(g=>g.weak || !g.item.subtype);
      issue(unknown?"uncertain":"violation","subtype","A "+name+" is required but unconfirmed.");
    }
    if(inventory && !inventory.some(g=>!g.subtype || subtype(g.subtype,name)))
      issue("insufficient-options","subtype","The supplied inventory lacks a "+name+".");
  }
  for(const {item,shape:s,colour,weak} of look) {
    const {id,category}=item;
    if(c.excludedIds?.includes(id)) issue("violation","excludedIds","This garment is excluded.",id);
    if(c.excludedCategories?.length && (weak || c.excludedCategories.includes(category)))
      issue(weak?"uncertain":"violation","category",weak?"Confirm the category against exclusions.":category+" are excluded.",id);
    for(const name of c.excludedSubtypes??[]) {
      const cats=possibleCategories(name);
      if(cats.length && !cats.includes(category) && !weak) continue;
      if(weak || !item.subtype || /^(unknown|other)$/i.test(item.subtype))
        issue("uncertain","subtype","Check whether this is a "+name+".",id);
      else if(subtype(item.subtype,name)) issue("violation","subtype","The "+s.label+" is excluded by the "+name+" rule.",id);
    }
    if(c.noCrops && category==="Tops") {
      if(weak || !s.length) issue("uncertain","noCrops","Confirm top length.",id);
      else if(s.length.includes("crop")) issue("violation","noCrops","Cropped tops are excluded.",id);
    }
    if(c.noSleeveless && category!=="Bottoms") {
      if(weak || (!s.sleeveLength && !s.sleeve)) issue("uncertain","noSleeveless","Confirm the sleeves on the "+s.label+".",id);
      else if(s.sleeveLength==="none") issue("violation","noSleeveless","Sleeveless pieces are excluded.",id);
    }
    if(c.excludedPatterns?.length) {
      const reliable=item.confirmed?.pattern || (!weak && !colour.missing.includes("low pattern confidence"));
      if(!reliable || colour.pattern==="unknown" || colour.pattern==="mixed")
        issue("uncertain","excludedPatterns","Confirm the print on the "+s.label+".",id);
      else if(c.excludedPatterns.includes(colour.pattern))
        issue("violation","excludedPatterns","The "+s.label+" has an excluded "+colour.pattern+" print.",id);
    }
    for(const name of c.excludedColours??[]) {
      const reliable=colour.palette.filter(x=>x.user || (!weak && x.confidence>=.5));
      if(reliable.some(x=>shade(x,name))) issue("violation","excludedColours","The "+s.label+" contains excluded "+name+".",id);
      else if(!reliable.length || reliable.length!==colour.palette.length || colour.missing.some(m=>/colour/.test(m) && !m.includes("estimated")))
        issue("uncertain","excludedColours","Check the "+s.label+" palette for "+name+".",id);
    }
  }
  for (const rule of c.coverage??[]) {
    const ok=covers(look,rule);
    if(!ok) issue(ok===null?"uncertain":"violation","coverage","Coverage requirement "+rule+" is "+(ok===null?"unconfirmed.":"unmet."));
  }
  for(const style of c.requiredAesthetics??[]) {
    const match=stylingContext(look.map(g=>g.shape),style);
    if(!match.cues.length || look.some(g=>g.weak)) issue("uncertain","aesthetics","Confirm the "+style+" cues.");
    else if(match.aligned.length<2) issue("violation","aesthetics","Insufficient "+style+" cues for the strict request.");
  }
  for(const season of c.requiredSeasons??[]) for(const {item,weak} of look) {
    const tags=item.styling?.seasons?.value;
    if(!tags?.length || weak) issue("uncertain","season","Confirm suitability for "+season+".",item.id);
    else if(!tags.some(t=>normal(t)===season)) issue(tags.some(t=>/weather/i.test(t))?"uncertain":"violation",
      "season","The season tags do not establish "+season+" suitability.",item.id);
  }
  for(const name of p.subtypes??[]) if(banned(name)||categoryBanned(name))
    issue("hard-vs-soft","subtypes","The preferred "+name+" conflicts with an exclusion.");
  for(const name of p.patterns??[]) if(c.excludedPatterns?.includes(normal(name)))
    issue("hard-vs-soft","patterns","The preferred "+name+" print is excluded.");
  for(const cat of p.categories??[]) if(c.excludedCategories?.includes(cat))
    issue("hard-vs-soft","categories","The preferred "+cat+" category is excluded.");
  for(const name of p.colours??[]) if(c.excludedColours?.some(v=>normal(name)===normal(v)))
    issue("hard-vs-soft","colours","Preferred "+name+" is excluded.");
  if(p.layering==="minimal" && c.requiredCategories?.includes("Outerwear"))
    issue("hard-vs-soft","layering","Outerwear is required despite the preference for fewer layers.");
  if(p.comfort?.includes("sleeveless") && c.noSleeveless)
    issue("hard-vs-soft","comfort","Sleeveless pieces are preferred and excluded.");
  for(const f of conflicts) if(f.kind==="violation" && f.id && c.requiredIds?.includes(f.id) && f.field!=="requiredIds") {
    f.kind="contradiction";
    f.action="Resolve the exclusion or change the required garment.";
  }
  const violations=conflicts.filter(f=>!["hard-vs-soft","uncertain"].includes(f.kind));
  const uncertain=conflicts.filter(f=>f.kind==="uncertain");
  const status=violations.length?"ineligible":uncertain.length?"uncertain":"eligible";
  return {status,violations,uncertain,conflicts,requiresResolution:conflicts.some(f=>["hard-vs-soft","contradiction","uncertain"].includes(f.kind))};
}
