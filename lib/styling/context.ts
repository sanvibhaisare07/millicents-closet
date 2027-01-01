import { eligibility, resolveContext, type Conflict } from "./constraints.ts";
import { climateFactors } from "./climate.ts";
import { evidence, normal, shade, subtype, type Look } from "./evidence.ts";
import { formalityRange, mean, occasionFactors, score, type FormalityRanges } from "./occasion.ts";
import { weighted } from "./silhouette.ts";
import type { StyleProfile, StylePreferences, StylingRequest } from "./request.ts";
import type { ShapeInput } from "./shape.ts";

export const contextWeights=Object.freeze({occasionCompatibility:22,formalityCompatibility:14,
  aestheticCompatibility:14,weatherCompatibility:18,seasonalCompatibility:6,
  comfortSuitability:12,practicalitySuitability:10,preferenceAlignment:18});
export interface ContextOptions {
  request?:StylingRequest;
  profile?:StyleProfile;
  contextWeights?:Partial<Record<keyof typeof contextWeights,number>>;
  formalityRanges?:FormalityRanges;
}
function personal(look:Look,p:StylePreferences) {
  const votes:{field:string;value:number;message:string}[]=[];
  const missing:string[]=[];
  function record(field:string,value:number|null,message:string) {
    if(value==null) missing.push(field);
    else votes.push({field,value,message});
  }
  const pieces=look.map(g=>g.shape);
  const palette=look.flatMap(g=>g.colour.palette);
  for (const key of ["colours","dislikedColours"] as const) {
    const names=p[key];
    if(!names?.length) continue;
    const avoid=key==="dislikedColours";
    const hit=palette.find(c=>names.some(n=>shade(c,n)));
    const partial=look.some(g=>!g.colour.palette.length);
    record(key,hit?avoid?15:95:partial?null:avoid?90:45,hit?
      hit.name+(avoid?" is a disliked colour.":" matches a preferred colour."):
      (avoid?"The palette avoids ":"The palette lacks ")+names.join(" or ")+".");
  }
  if(p.palette && p.palette!=="any") {
    const neutral=p.palette==="neutral";
    const proportions=look.map(g=>g.colour.palette.length?g.colour.palette.reduce((n,c)=>
      n+((neutral?c.neutral || c.nearNeutral:!c.neutral && !c.nearNeutral)?c.coverage:0),0):null);
    const valid=proportions.filter(n=>n!=null);
    const share=valid.reduce((s,n)=>s+n,0)/valid.length;
    record("palette",valid.length?score(15+80*share):null,
      "The "+p.palette+" share averages "+Math.round(100*share)+"% across known garment palettes.");
  }
  if(p.accent) {
    const accents=new Set(palette.filter(c=>!c.neutral&&!c.nearNeutral&&c.coverage>=.15).map(c=>c.family));
    const known=look.every(g=>g.colour.palette.length);
    const one=accents.size===1&&palette.some(c=>c.neutral||c.nearNeutral);
    record("accent",known?(one?100:25):null,one?
      "One colour family stands out against the neutrals.":"The palette is an approximation of a single accent.");
  }
  function property(field:string,targets:readonly string[]|undefined,observed:(string|null|undefined)[],
                    avoid=false,match=(x:string,y:string)=>normal(x)===normal(y)) {
    if (!targets?.length) return;
    const known=observed.filter((v):v is string=>!!v && v!=="unknown");
    const hit=known.find(v=>targets.some(t=>match(v,t)));
    const value=hit?avoid?15:95:known.length?avoid?90:42:null;
    record(field,value,hit?hit+" "+(avoid?"is disliked.":"matches the "+field+" preference."):
      "Observed "+field+(avoid?" avoid ":" do not include ")+targets.join(" or ")+".");
  }
  const patterns=look.map(g=>g.colour.pattern);
  property("patterns",p.patterns,patterns);
  property("disliked patterns",p.dislikedPatterns,patterns,true);
  property("categories",p.categories,pieces.map(s=>s.category));
  property("disliked categories",p.dislikedCategories,pieces.map(s=>s.category),true);
  property("subtypes",p.subtypes,pieces.map(s=>s.subtype),false,subtype);
  property("disliked subtypes",p.dislikedSubtypes,pieces.map(s=>s.subtype),true,subtype);
  property("silhouettes",p.silhouettes,pieces.flatMap(s=>[s.fit,s.cut,s.structure,...s.details]));
  property("lengths",p.lengths,pieces.map(s=>s.length));
  property("rises",p.rises,pieces.map(s=>s.rise));
  property("sleeves",p.sleeves,pieces.flatMap(s=>[s.sleeve,s.sleeveLength]));
  property("necklines",p.necklines,pieces.map(s=>s.neckline));
  return {votes,missing,value:mean(votes.map(v=>v.value))};
}

export function evaluateContext(items:readonly ShapeInput[],options:ContextOptions={}) {
  const request=options.request??{}, look=evidence(items);
  const {preferences:p,constraints}=resolveContext(request,options.profile);
  const hard=eligibility(look,request,options.profile);
  const event=occasionFactors(look,request,p,options.formalityRanges);
  const climate=climateFactors(look,request,p,event.activity);
  const alignment=personal(look,p);
  const {occasionCompatibility,formalityCompatibility,aestheticCompatibility}=event;
  const {weatherCompatibility,seasonalCompatibility,comfortSuitability,practicalitySuitability}=climate;
  const scores={occasionCompatibility,formalityCompatibility,aestheticCompatibility,weatherCompatibility,
    seasonalCompatibility,comfortSuitability,practicalitySuitability,preferenceAlignment:alignment.value};
  const weights={...contextWeights,...options.contextWeights};
  // Occasion already incorporates its target formality. The underlying component remains inspectable.
  const overall=weighted({...scores,formalityCompatibility:occasionCompatibility!=null && weights.occasionCompatibility>0?
    null:formalityCompatibility},weights);
  const conflicts:Conflict[]=[...hard.conflicts];
  const positiveFactors:string[]=[], potentialConflicts:string[]=[];
  const missing=[...alignment.missing];
  const adjustments=[...climate.suggestedAdjustments];
  const names=new Intl.ListFormat("en",{type:"conjunction"}).format(look.map(g=>g.shape.label));
  const note=(n:number,message:string)=>(n>=70?positiveFactors:potentialConflicts).push(message);
  if(request.season && request.season!=="unknown" && !climate.seasonSuperseded && seasonalCompatibility==null)
    missing.push("regional season evidence");
  if(request.occasion && !event.event) missing.push("unknown occasion");
  if(event.event && occasionCompatibility!=null && !event.belowRange) {
    const verb=look.length===1?" suits ":" suit ";
    note(occasionCompatibility,"The "+names+
      (occasionCompatibility>=70?verb:" may need adjustments for ")+event.event.name+".");
  }
  if(event.target.length && formalityCompatibility==null) missing.push("garment formality");
  if(formalityCompatibility!=null) {
    if(event.raisedBy) positiveFactors.push("The structured "+event.raisedBy+" raises the estimated formality.");
    if(formalityCompatibility<70 || event.belowRange) {
      const tooCasual=event.belowRange;
      const message="The "+names+(look.length===1?" looks":" look")+(tooCasual?" more casual":" more formal")+
        (event.event?" than the target for "+event.event.name+".":" than requested.");
      potentialConflicts.push(message);
      adjustments.push(tooCasual?"Try a more structured piece.":"Consider a less structured layer.");
      if(request.inventory && (request.inventory.length===0 || request.inventory.every(item=>{
        const range=formalityRange(evidence([item])[0],options.formalityRanges);
        return range && (tooCasual?range[1]+.35<Math.min(...event.target):range[0]>Math.max(...event.target));
      }))) conflicts.push({kind:"insufficient-options",field:"formality",message:"The supplied wardrobe has limited formality options.",
        action:"Consider a different formality target or check the garment descriptions."});
    } else positiveFactors.push("The estimated formality of the "+names+" is close to the requested range.");
  }
  for (const m of event.matches) {
    if(m.score==null) missing.push(m.style+" cues");
    else note(m.score,m.tagged?"A garment carries the "+m.style+" tag.":m.cues.length?
      "The "+m.cues.join(" and ")+" cues support "+m.style+".":"Few observed cues support "+m.style+".");
  }
  if(climate.climate || request.weather?.rain || request.weather?.windKph) {
    if(climate.climate) missing.push(...climate.missingWarmth.map(id=>"warmth of "+look.find(g=>g.item.id===id)!.shape.label));
    if(weatherCompatibility!=null) {
      const message="The "+names+(weatherCompatibility>=70?" look practical for ":" may be less comfortable in ")+
        (climate.climate?climate.climate+" conditions":request.weather?.rain?"rain":"wind")+".";
      note(weatherCompatibility,message);
      if(weatherCompatibility<65) conflicts.push({kind:"compromise",field:"weather",message,
        action:adjustments[0]??"Review layer weight for the supplied conditions."});
      if(climate.removable) positiveFactors.push("The outer layer can come off when moving between settings.");
    }
  }
  if(seasonalCompatibility!=null) note(seasonalCompatibility,"The "+names+" offer "+
    (seasonalCompatibility>=70?"support":"limited evidence")+" for "+request.season+" wear.");
  if(comfortSuitability!=null) note(comfortSuitability,"The "+names+(comfortSuitability>=70?" reflect ":" may conflict with ")+
    [...(p.comfort??[]),...(p.coverage??[]),...(p.layering && p.layering!=="any"?[p.layering+" layering"]:[])].join(", ")+".");
  else if(p.comfort?.length || p.coverage?.length) missing.push("comfort or coverage details");
  if(practicalitySuitability!=null && (practicalitySuitability<60 || practicalitySuitability>=70))
    note(practicalitySuitability,"Estimated ease and coverage "+
      (practicalitySuitability>=70?"support ":"may limit ")+(event.activity??request.setting??"movement")+".");
  else if(practicalitySuitability!=null && !positiveFactors.length && !potentialConflicts.length)
    potentialConflicts.push("Check movement in the "+names+" during "+(event.activity??"long wear")+".");
  for (const v of alignment.votes) note(v.value,v.message);
  missing.push(...hard.uncertain.map(x=>x.field));
  for(const g of look) if(g.weak) missing.push("low recognition confidence for "+g.shape.label);
  const useColour=!!(p.palette && p.palette!=="any" || p.colours?.length || p.dislikedColours?.length || constraints.excludedColours?.length);
  const usePattern=!!(p.patterns?.length || p.dislikedPatterns?.length);
  const quality=mean(look.map(g=>{
    const {colour,item}=g;
    let q=item.evidenceQuality??.8;
    if(useColour) q=Math.min(q,colour.palette.reduce((n,c)=>n+c.coverage*c.confidence,0));
    if(usePattern) q=Math.min(q,colour.pattern==="unknown"?0:item.confirmed?.pattern?1:item.patternConfidence??.76);
    return score(100*q);
  }))??0;
  const confidence=overall==null?0:score(quality/(1+.18*new Set(missing).size));
  const explanation=[conflicts[0]?.message,potentialConflicts[0],positiveFactors[0]]
    .filter((v,i,a)=>v && a.indexOf(v)===i).join(" ");
  return {scoringVersion:"context-7.5",overall,...scores,weights,confidence,eligibility:hard.status,
    violations:hard.violations,uncertain:hard.uncertain,requiresResolution:hard.requiresResolution,conflicts,
    positiveFactors,potentialConflicts,suggestedAdjustments:[...new Set([...adjustments,...conflicts.map(c=>c.action)])],
    missing:[...new Set(missing)],explanation,climate,occasion:event,preferenceEvidence:alignment.votes,
    constraints};
}
