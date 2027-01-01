import taxonomy from "../../fitting/taxonomy.json" with {type:"json"};
import type { GarmentCategory as Role, SelectedGarmentLayers } from "../../studio/outfits.ts";
import type { WardrobeGarment } from "../../studio/wardrobe-contract.ts";
import { normal, shade, subtype } from "../evidence.ts";
import { prepareGarment } from "../garment.ts";
import { shapeFromIntelligence } from "../shape.ts";
import type { Constraints, StylePreferences } from "../request.ts";

const categories:Record<string,Role>={top:"Tops",bottom:"Bottoms",dress:"Dresses",outerwear:"Outerwear"};
const roles=new Map<string,Role>();
for(const [role,groups] of Object.entries(taxonomy))
  for(const item of Object.values(groups).flat()) roles.set(normal(item),role as Role);
for(const [name,role] of Object.entries(categories)) roles.set(name,role);
const nouns=new Map<string,string>();
for(const noun of roles.keys()) {
  nouns.set(noun,noun);
  if(!noun.endsWith("s")||noun.endsWith("dress")) nouns.set(noun+(noun.endsWith("dress")?"es":"s"),noun);
}
nouns.set("pants","trousers");
nouns.set("puffer coat","puffer jacket");
nouns.set("puffer","puffer jacket");
const nounRE=new RegExp("\\b("+[...nouns.keys()].sort((a,b)=>b.length-a.length).join("|")+")\\b","g");
const colourRE=/\b(black|white|ivory|cream|blue|navy|red|orange|yellow|olive|green|brown|chocolate|tan|beige|grey|gray|pink|purple|lilac|burgundy|teal|sage|peach|lavender|neutral)\b/g;
const patternRE=/\b(floral|flower|striped?|stripes|solid|plain|checked?|plaid|polka dots?|animal|graphic|geometric|abstract)\b/;
const negative=/\b(no|avoid|without|except|exclude|never|do not|nothing|not|skip|anything but)\b/;
function append<T extends object,K extends keyof T>(object:T,key:K,value:T[K] extends readonly (infer V)[]|undefined?V:never) {
  const old=object[key];
  Object.assign(object,{[key]:[...new Set([...(Array.isArray(old)?old:[]),value])]});
}
export interface Inventory {
  wardrobe:readonly WardrobeGarment[];
  layers?:SelectedGarmentLayers;
  chosen?:string;
}
type Scope="exclude"|"dislike"|"prefer"|"neutral"|"require";
export function entities(text:string,{wardrobe,layers={},chosen}:Inventory) {
  const constraints:Constraints={}, preferences:StylePreferences={};
  const ambiguous:string[]=[],unresolved:string[]=[],missing:string[]=[];
  let replace:Role|undefined,keep=false,remove=false,scope:Scope="require";
  const clean=text.replace(/\bdress (?:me|us|myself)\b/g,"").replace(/without (?:looking )?overdressed|not too formal/g,"")
    .replace(/\b(nothing too revealing|modest|cover my shoulders|no midriff|full length only)\b/g,phrase=>{
      if(/revealing|modest|midriff/.test(phrase)) append(constraints,"coverage","no-midriff");
      if(/revealing|modest|shoulders/.test(phrase)) append(constraints,"coverage","covered-shoulders");
      if(phrase.includes("length")) append(constraints,"coverage","full-length");
      return "";
    }).replace(/\bmy (family|friends|outfit|look|class|college|presentation|internship|interview|meeting|date|holiday|flight|trip|party|concert|lectures?)\b/g,"$1")
    .replace(/\bkeep it\b/g,"").replace(/\b(?:in|for) the (morning|evening|afternoon)\b/g,"").replace(/\b(not without|without)\b/g,"|$1")
    .replace(/anything but/g,"except").replace(/\b(?:but|instead|with|then)\b/g,"|$& ")
    .replace(/([.?!;])/g,"$1|");
  for(const part of clean.split("|")) {
    scope="require";
    for(const raw of part.split(/,|\b(?:and|or|plus)\b/)) {
      const clause=raw.trim();
      if(!clause) continue;
      const change=/\b(replace|swap|change|remove|take off)\b/.test(clause);
      const preserve=/\b(keep|preserve|leave on)\b/.test(clause);
      if(/\b(do not mind|do not (?:exclude|avoid)|not against|(?:are|is) (?:okay|fine|ok)|fine with|do not dislike)\b/.test(clause)) scope="neutral";
      else if(/\b(rather not|prefer not|dislike|do not like)\b/.test(clause)) scope="dislike";
      else if(negative.test(clause)) scope="exclude";
      else if(/\b(prefer|love|like)\b/.test(clause)) scope="prefer";
      else if(/\b(wear|include|must|only|use|want|keep|replace|change|style|need|add)\b/.test(clause)) scope="require";
      if(scope==="neutral") continue;
      if(/\b(do not want no|not without|do not not|no more than)\b/.test(clause)){
        ambiguous.push("Please say which pieces to include or avoid.");continue;
      }
      const ban=scope==="exclude", dislike=scope==="dislike";
      const colours=clause.match(colourRE)??[];
      const pattern=clause.match(patternRE)?.[0]?.replace(/^stripe.*$/,"stripe").replace("plain","solid")
        .replace("flower","floral").replace("checked","check").replace(/^polka dots?$/,"dot");
      const matches=[...clause.matchAll(nounRE)];
      const noun=nouns.get(matches[0]?.[0]??"");
      const role=noun && roles.get(noun);
      const ref=/\b(my|this|that|the|these|those)\b/.test(clause.slice(0,matches[0]?.index)) || preserve || /\bstyle\b/.test(clause);
      const worn=/\b(this|these|wearing|on me|on the doll)\b/.test(clause)||preserve;
      if(matches.length>1) {ambiguous.push("Separate garments with “and” so I can identify each one.");continue;}
      if(change&&role&&!ban) {
        if(replace) ambiguous.push("Choose one piece to change at a time.");
        replace=role;
        remove=/\b(remove|take off)\b/.test(clause);
        if(remove&&role!=="Outerwear") missing.push("Removing that piece would leave an incomplete outfit. Choose a replacement.");
        if(!layers[role]) missing.push("Select a "+role.toLowerCase()+" piece to change first.");
        if(!colours.length&&!pattern&&!preserve) continue;
      }
      if(preserve) keep=true;
      if(!noun && /\b(this|these)\b/.test(clause) && /\b(style|wear|keep)\b/.test(clause)) {
        const selected=chosen?[chosen]:Object.values(layers);
        if(selected.length===1) append(constraints,ban?"excludedIds":"requiredIds",selected[0]);
        else ambiguous.push("Which piece do you mean? Choose it in Style around.");
        continue;
      }
      if(noun&&role&&ref&&!dislike) {
        const fit=clause.match(/\b(oversized|fitted|loose|baggy)\b/)?.[0];
        const candidates=wardrobe.filter(g=>{
          if(g.intelligence.category?.value!==role || ((worn||change)&&layers[role]!==g.id)) return false;
          const item=shapeFromIntelligence(g.intelligence),look=prepareGarment(item);
          const name=normal(g.name??"");
          const label=item.subtype||name;
          if(!categories[noun] && !subtype(label,noun) &&
            !(worn&&/^(trousers|jacket)$/.test(noun)) &&
            !(subtype(name,noun)&&subtype(noun,label))) return false;
          return (!fit||subtype([item.fit,label,name].join(" "),fit))&&(!pattern||look.pattern===pattern)
            && colours.every(c=>look.palette.some(s=>s.confidence>=.5&&shade(s,c)));
        });
        const description=[...colours,pattern,noun].filter(Boolean).join(" ");
        const exact=candidates.filter(g=>g.id===chosen);
        const named=candidates.filter(g=>normal(g.name??"")===description);
        const resolved=exact.length?exact:named.length?named:candidates;
        if(!resolved.length) unresolved.push(description);
        else if(resolved.length>1) ambiguous.push("Several pieces match “"+description+"”. Pick one in Style around.");
        else if(!change) append(constraints,ban?"excludedIds":"requiredIds",resolved[0].id);
        continue;
      }
      for(const colour of colours) {
        if(ban) append(constraints,"excludedColours",colour);
        else append(preferences,dislike?"dislikedColours":"colours",colour);
      }
      if(pattern) {
        if(ban) append(constraints,"excludedPatterns",pattern);
        else append(preferences,dislike?"dislikedPatterns":"patterns",pattern);
      }
      if(ban&&/\bsleeveless\b/.test(clause)) constraints.noSleeveless=true;
      else if(ban&&/\bcrop(?:ped)? tops?\b/.test(clause)) constraints.noCrops=true;
      else if(noun&&role) {
        const category=categories[noun];
        if(dislike||scope==="prefer") {
          if(category) append(preferences,dislike?"dislikedCategories":"categories",role);
          else append(preferences,dislike?"dislikedSubtypes":"subtypes",noun);
        } else if(category) append(constraints,ban?"excludedCategories":"requiredCategories",role);
        else append(constraints,ban?"excludedSubtypes":"requiredSubtypes",noun);
      } else if(!colours.length&&!pattern&&(negative.test(clause)||preserve||/\b(my|only|exclude|except)\b/.test(clause)&&!/\b(my family|my friends|only one)\b/.test(clause)))
        missing.push("I couldn't identify that garment or restriction. Try its wardrobe type or colour.");
    }
  }
  return {constraints,preferences,unresolved,ambiguous,missing,replace,remove,keep};
}
