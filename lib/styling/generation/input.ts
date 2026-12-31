import calibration from "../../fitting/avatar.json" with { type: "json" };
import { validateProfile } from "../profile.ts";
import { warmth } from "../climate.ts";
import { garmentCategories, type GarmentCategory as Role, type SelectedGarmentLayers } from "../../studio/outfits.ts";
import type { GarmentIntelligence } from "../../studio/garment-intelligence.ts";
import type { FittingStatus } from "../../fitting/contract.ts";
import { eligibility, resolveContext, type Conflict } from "../constraints.ts";
import { evidence } from "../evidence.ts";
import { previewReadiness } from "../layering.ts";
import { occasions,formalityRange } from "../occasion.ts";
import { formalities, seasons, type StylingRequest, type StyleProfile } from "../request.ts";
import { orderedSelection } from "../selection.ts";
import { shapeFromIntelligence, type ShapeInput } from "../shape.ts";

export type WardrobeEntry=(ShapeInput | {
  intelligence:GarmentIntelligence; fitting?:FittingStatus; warnings?:readonly string[];
}) & { available?:boolean; revision?:string };
export const modes=["best","multiple","style","complete","replace","alternative","preview"] as const;
export const defaults={colour:32,silhouette:28,context:30,feasibility:6,confidence:4};
export interface GenerationOptions {
  mode?:typeof modes[number];
  request?:Omit<StylingRequest,"inventory">;
  profile?:StyleProfile;
  count?:number;
  diversity?:number;
  preview?:"ignore"|"prefer"|"require";
  selected?:Readonly<SelectedGarmentLayers>;
  lockedIds?:readonly string[];
  replace?:Role;
  change?:"lighter"|"more-formal"|"solid";
  removeOuterwear?:boolean;
  skipSignatures?:readonly string[];
  weights?:Partial<typeof defaults>;
  search?:"auto"|"exhaustive"|"bounded";
  budget?:number;
}
export type Problem={kind:Conflict["kind"]|"invalid"|"preview"|"structure"|"replacement"|"search-limit";
  message:string;action:string;id?:string;field?:string};
export type Filtered={id:string;reasons:Problem[]};
export const compare=(a:string,b:string)=>a<b?-1:a>b?1:0;
const isId=(v:unknown)=>typeof v==="string" && !!v.trim();
const invalid=(reason:string):never=>{throw new RangeError(reason);};
function keys(o:object,allowed:string[]) {
  if(!o || typeof o!=="object" || Array.isArray(o) || Object.keys(o).some(k=>!allowed.includes(k)))
    invalid("Unsupported request field. Check the generation options.");
}
function validate(o:GenerationOptions) {
  keys(o,["mode","request","profile","count","diversity","preview","selected","lockedIds","replace",
    "change","removeOuterwear","skipSignatures","weights","search","budget"]);
  const r=o.request??{};
  keys(r,["occasion","activity","aesthetics","formality","time","setting","season","weather","activityLevel",
    "preferences","constraints"]);
  const check=(value:unknown,values:readonly string[])=>{
    if(value!==undefined && (typeof value!=="string" || !values.includes(value))) invalid("Unsupported value for a styling option.");
  };
  check(o.mode,modes);check(o.preview,["ignore","prefer","require"]);check(o.search,["auto","bounded","exhaustive"]);
  check(o.replace,garmentCategories);
  check(o.change,["lighter","more-formal","solid"]);
  if(o.change && (!o.replace || o.removeOuterwear)) invalid("A change needs a replacement role.");
  check(r.season,seasons);check(r.formality,[...formalities,"more formal"]);
  check(r.setting,["indoors","outdoors","mixed","air-conditioned"]);
  check(r.time,["morning","afternoon","evening","night"]);check(r.activityLevel,["low","moderate","high"]);
  const activities=["study","social","work","walking","travel","dancing","rest","outdoors"];
  check(r.activity,activities);
  if(typeof r.occasion==="string") check(r.occasion,Object.keys(occasions));
  else if(r.occasion!==undefined) {
    const x=r.occasion;
    if(!isId(x.name) || !x.activity || !Array.isArray(x.range) || x.range.length!==2 ||
      !x.range.every(v=>formalities.includes(v)) || formalities.indexOf(x.range[0])>formalities.indexOf(x.range[1]))
      invalid("Invalid custom occasion.");
    check(x.activity,activities);
    resolveContext({aesthetics:x.aesthetics});
  }
  // Validate temporary values before spreading or deduplicating them into a profile.
  validateProfile({version:1,preferences:r.preferences===undefined?{}:r.preferences,
    constraints:r.constraints===undefined?{}:r.constraints});
  const w=r.weather??{};
  keys(w,["temperatureC","feelsLikeC","humidityPercent","rain","windKph","conditions"]);
  check(w.conditions,["hot","cold","cool","mild"]);
  if([w.temperatureC,w.feelsLikeC,w.humidityPercent,w.windKph].some(x=>x!==undefined&&!Number.isFinite(x))
    || (w.windKph??0)<0 || (w.humidityPercent??0)<0 || (w.humidityPercent??0)>100 ||
    (w.rain!==undefined && typeof w.rain!=="boolean")) invalid("Invalid weather measurements.");
  for(const [n,max] of [[o.count??5,50],[o.budget??1,100000]])
    if(!Number.isInteger(n)||n<1||n>max) invalid("Count or candidate budget outside its supported range.");
  const strength=o.diversity??.65;
  if(!Number.isFinite(strength)||strength<0||strength>1) invalid("Diversity must be between zero and one.");
  for(const array of [o.lockedIds,o.skipSignatures]) if(array!==undefined && (!Array.isArray(array)||!array.every(isId)))
    invalid("Use lists of garment IDs or signatures.");
  keys(o.selected??{},[...garmentCategories]);
  if(!Object.values(o.selected??{}).every(isId)) invalid("Missing selected garment ID.");
  keys(o.weights??{},Object.keys(defaults));
  const values=Object.values({...defaults,...o.weights});
  if(values.some(n=>!Number.isFinite(n)||n<0||n>10000)||!values.some(n=>n>0)) invalid("Invalid ranking weights.");
  if((o.mode==="replace")!==!!o.replace || (o.removeOuterwear!==undefined &&
    (typeof o.removeOuterwear!=="boolean" || o.replace!=="Outerwear"))) invalid("Choose a replacement role or remove outerwear.");
}

export function prepare(entries:readonly WardrobeEntry[],o:GenerationOptions={}) {
  validate(o);
  const mode=o.mode??"multiple", selected=o.selected??{}, preview=o.preview??(mode==="preview"?"require":"ignore");
  const count=mode==="best"?1:o.count??5;
  const exclusions:Filtered[]=[],conflicts:Problem[]=[];
  const all=new Map<string,ShapeInput>(), revisions=new Map<string,string>(), ids=new Set<string>();
  function conflict(kind:Problem["kind"],message:string,action:string,id?:string) {
    conflicts.push({kind,message,action,id});
  }
  for(const entry of entries) {
    const raw="intelligence" in entry?entry.intelligence:null;
    const id="intelligence" in entry?entry.intelligence.id:entry.id;
    if(!isId(id) || ids.has(id)) invalid("Wardrobe IDs must be distinct and nonempty.");
    ids.add(id);
    if(entry.available!==undefined && typeof entry.available!=="boolean") invalid("Invalid garment availability.");
    if(entry.available===false || (raw && !raw.category)) {
      exclusions.push({id,reasons:[{kind:entry.available===false?"unavailable":"uncertain",
        message:"Garment unavailable or category unconfirmed.",action:"Check this wardrobe entry."}]});
      continue;
    }
    const item="intelligence" in entry?shapeFromIntelligence(entry.intelligence,entry.fitting,entry.warnings):entry;
    if(!garmentCategories.includes(item.category)) invalid("Unknown Studio slot.");
    const f=item.fitting;
    const result=f?.result as {garmentId?:string;avatarVersion?:string;structure?:{category?:string}}|undefined;
    const mismatched=(result?.garmentId!=null && result.garmentId!==id) ||
      (result?.avatarVersion!=null && result.avatarVersion!==calibration.version) ||
      (result?.structure?.category!=null && result.structure.category!==item.category);
    if(f?.status==="ready" && (!isId(f.asset) || mismatched)) {
      all.set(id,{...item,fitting:{...f,asset:undefined},
        warnings:[...(item.warnings??[]),mismatched?"Fitting metadata does not match this garment or avatar.":"Missing fitted asset."]});
    } else all.set(id,item);
    revisions.set(id,entry.revision??raw?.analysisVersion??"");
  }
  const inventory=[...all.values()].sort((a,b)=>compare(a.id,b.id));
  const current:ShapeInput[]=[];
  for(const role of garmentCategories) {
    const id=selected[role];
    if(!id) continue;
    const item=all.get(id);
    if(!item) conflict("unavailable","A selected piece is unavailable.","Check the selection.",id);
    else if(item.category!==role) invalid("A selected garment does not match its Studio role.");
    else current.push(item);
  }
  if((mode==="complete" || mode==="replace") && !Object.keys(selected).length) invalid("Supply a Studio selection.");
  if(o.replace && !selected[o.replace]) invalid("Select an existing garment to replace.");
  if(o.replace && !conflicts.length) {
    orderedSelection(current);
    if(!selected.Dresses && !(selected.Tops && selected.Bottoms)) invalid("Replace requires a complete outfit.");
  }
  const required=new Set(o.lockedIds??[]);
  if(mode==="complete" || mode==="replace" || mode==="style")
    for(const g of current) if(g.category!==o.replace) required.add(g.id);
  const request:StylingRequest={...o.request,constraints:{...o.request?.constraints,
    requiredIds:[...new Set([...(o.request?.constraints?.requiredIds??[]),...required])].sort(compare)}};
  const {constraints:c,preferences}=resolveContext(request,o.profile);
  const pins=new Set(c.requiredIds);
  if(mode==="style" && !pins.size) invalid("Choose a garment to style.");
  if(o.replace && pins.has(selected[o.replace]!))
    conflict("contradiction","The piece to replace is locked.","Unlock it or choose a different role.",selected[o.replace]);
  const preflight=eligibility([],{...request,inventory},o.profile);
  conflicts.push(...preflight.conflicts.filter(f=>["contradiction","hard-vs-soft","unavailable","insufficient-options"].includes(f.kind)));
  const pinned=inventory.filter(g=>pins.has(g.id));
  try { if(pinned.length) orderedSelection(pinned); }
  catch { conflict("contradiction","The required pieces cannot share a Studio outfit.","Change a required garment."); }
  const slots=new Map(pinned.map(g=>[g.category,g.id]));
  const groups:Record<Role,ShapeInput[]>={Tops:[],Bottoms:[],Dresses:[],Outerwear:[]};
  const filter={excludedCategories:c.excludedCategories??[],excludedIds:c.excludedIds??[],
    excludedSubtypes:c.excludedSubtypes??[],excludedColours:c.excludedColours??[],
    excludedPatterns:c.excludedPatterns??[],
    noCrops:c.noCrops??false,noSleeveless:c.noSleeveless??false,requiredSeasons:c.requiredSeasons??[]};
  const old=current.find(g=>g.category===o.replace);
  for(const item of inventory) {
    const {id,category}=item;
    const reasons:Problem[]=[...eligibility(evidence([item]),{constraints:filter}).conflicts];
    if(preview==="require" && !previewReadiness([item]).available)
      reasons.push({kind:"preview",message:"A usable fitted preview is unavailable.",action:"Allow styling without a preview or finish fitting."});
    if(slots.has(category) && slots.get(category)!==id)
      reasons.push({kind:"structure",message:"Slot reserved for a required garment.",action:"Keep the required piece."});
    if(o.replace && (id===selected[o.replace] || !selected[category] || (o.removeOuterwear && category==="Outerwear")))
      reasons.push({kind:"replacement",message:"Outside the requested change.",action:"Keep the remaining roles unchanged."});
    if(!reasons.length && category===o.replace && old && o.change) {
      const next=evidence([item])[0], before=evidence([old])[0];
      const change=o.change;
      const value=(piece:typeof next)=>{
        if(change==="lighter") return warmth(piece);
        if(change==="solid") return piece.colour.pattern==="unknown" || piece.colour.missing.includes("low pattern confidence")?
          null:Number(piece.colour.pattern==="solid");
        const range=formalityRange(piece);
        return range?(range[0]+range[1])/2:null;
      };
      const a=change==="solid"?0:value(before),b=value(next);
      if(a==null || b==null || next.weak || (change!=="solid" && before.weak))
        reasons.push({kind:"uncertain",message:"Unconfirmed replacement property.",action:"Confirm the "+change+" comparison."});
      else if(change==="lighter"?b>=a:b<=a)
        reasons.push({kind:"replacement",message:"Does not meet the requested change.",action:"Review the "+change+" requirement."});
    }
    if(reasons.length) {
      exclusions.push({id,reasons});
      if(pins.has(id)) conflicts.push(...reasons.map(f=>({...f,id})));
    } else groups[category].push(item);
  }
  exclusions.sort((a,b)=>compare(a.id,b.id));
  return {inventory,revisions,groups,selected,current,request,pins,preferences,constraints:c,mode,count,preview,
    exclusions,conflicts,total:entries.length,eligible:entries.length-exclusions.length};
}
export type Plan=ReturnType<typeof prepare>;
