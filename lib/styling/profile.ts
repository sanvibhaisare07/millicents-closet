import { garmentCategories } from "../studio/outfits.ts";
import { patternTypes } from "./garment.ts";
import { aesthetics } from "./proportion.ts";
import { comfortChoices, coverageTypes, formalities, seasons, type StyleProfile } from "./request.ts";

const key="millicent-style-profile";
const legacyKey="millicent-closet-profile-v2";
type Store=Pick<Storage,"getItem"|"setItem">;
export const emptyProfile=():StyleProfile=>({version:1,preferences:{},constraints:{}});
const object=(x:unknown):x is Record<string,unknown>=>!!x && typeof x==="object" && !Array.isArray(x);
const strings=(v:unknown):v is string[]=>Array.isArray(v) && v.every(x=>typeof x==="string" && x.trim().length>0);
const choices=(list:readonly string[])=>(v:unknown)=>strings(v) && v.every(t=>list.includes(t));
const bool=(v:unknown)=>typeof v==="boolean";
type Validators<T> = Record<keyof T,(x:unknown)=>boolean>;
const preferences:Validators<StyleProfile["preferences"]>={
  aesthetics:choices(aesthetics),colours:strings,dislikedColours:strings,patterns:strings,dislikedPatterns:strings,
  categories:choices(garmentCategories),dislikedCategories:choices(garmentCategories),subtypes:strings,dislikedSubtypes:strings,
  silhouettes:strings,lengths:strings,rises:strings,sleeves:strings,necklines:strings,
  accent:bool,palette:v=>v==="any" || v==="neutral" || v==="colourful",
  layering:v=>v==="any" || v==="minimal" || v==="additional",formality:choices(formalities),
  comfort:choices(comfortChoices),coverage:choices(coverageTypes),
  comfortC:v=>Array.isArray(v) && v.length===2 && v.every(Number.isFinite) && v[0]<v[1],
};
const constraints:Validators<StyleProfile["constraints"]>={
  requiredIds:strings,excludedIds:strings,requiredCategories:choices(garmentCategories),
  excludedCategories:choices(garmentCategories),requiredSubtypes:strings,excludedSubtypes:strings,
  excludedColours:strings,excludedPatterns:choices(patternTypes.filter(p=>p!=="unknown")),
  noSleeveless:bool,noCrops:bool,coverage:choices(coverageTypes),
  requiredAesthetics:choices(aesthetics),requiredSeasons:choices(seasons.filter(s=>s!=="unknown")),
};

export function validateProfile(p:unknown):asserts p is StyleProfile {
  if (!object(p) || p.version!==1 || Object.keys(p).some(k=>!["version","preferences","constraints"].includes(k)))
    throw new Error("Unsupported style profile. Review or reset it before use.");
  for(const [name,checks] of Object.entries({preferences,constraints})) {
    const fields=p[name];
    if(!object(fields)) throw new Error("Invalid profile section "+name);
    for (const [k,v] of Object.entries(fields))
      if(!Object.hasOwn(checks,k) || !(checks as Validators<Record<string,unknown>>)[k](v))
        throw new Error("Invalid style profile field "+k);
  }
}
function migrate(raw:string|null) {
  const p=emptyProfile();
  if (!raw) return p;
  const old=JSON.parse(raw)?.preferences;
  if (!object(old)) return p;
  if (strings(old.favoriteColours)) p.preferences.colours=old.favoriteColours;
  if (strings(old.avoidColours)) p.preferences.dislikedColours=old.avoidColours;
  if (strings(old.favoriteStyles)) p.preferences.aesthetics=aesthetics.filter(a=>
    old.favoriteStyles instanceof Array && old.favoriteStyles.some(s=>s.trim().toLowerCase()===a));
  return p;
}
export function styleProfileStore(storage:Store=globalThis.localStorage) {
  function read():StyleProfile {
    const raw=storage.getItem(key);
    if (raw===null) return migrate(storage.getItem(legacyKey));
    const p:unknown=JSON.parse(raw);
    validateProfile(p);
    return p;
  }
  function save(p:StyleProfile) {
    validateProfile(p);
    storage.setItem(key,JSON.stringify(p));
    return p;
  }
  function update(patch:Partial<Omit<StyleProfile,"version">>) {
    const p=read();
    return save({version:1,preferences:{...p.preferences,...patch.preferences},
      constraints:{...p.constraints,...patch.constraints}});
  }
  function remove<K extends "preferences"|"constraints">(section:K,field:keyof StyleProfile[K]) {
    const p=read();
    delete p[section][field];
    return save(p);
  }
  // Persist a neutral record so old preferences cannot reappear after reset.
  return {read,update,remove,reset:()=>save(emptyProfile())};
}
