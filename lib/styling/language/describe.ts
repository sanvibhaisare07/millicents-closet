import type { WardrobeGarment } from "../../studio/wardrobe-contract.ts";
import type { Interpretation } from "./interpret.ts";

export function describe(result:Interpretation,wardrobe:readonly WardrobeGarment[]) {
  const {request:r,options:o,hard:h,soft:p}=result;
  const name=(id:string)=>wardrobe.find(g=>g.id===id)?.name??"saved garment";
  const details=[
    o.removeOuterwear?"Remove outerwear":o.replace?"Change "+o.replace.toLowerCase():o.selected?"Complete outfit":"",
    o.change,o.count&&o.count+" look"+(o.count===1?"":"s"),
    typeof r.occasion==="string"&&r.occasion.replace(/[A-Z]/g,c=>" "+c.toLowerCase()),
    ...r.aesthetics??[],r.formality,r.activity&&!r.occasion&&r.activity,r.setting,result.date,r.time,r.season,
    r.weather?.temperatureC!=null&&r.weather.temperatureC+"°C",r.weather?.conditions,r.weather?.rain&&"rain",
    p.layering&&p.layering+" layers",...p.comfort??[],
    ...[...p.subtypes??[],...p.categories??[],...p.colours??[],...p.patterns??[]].map(s=>"Prefer "+s),
    ...[...p.dislikedSubtypes??[],...p.dislikedCategories??[],...p.dislikedColours??[],...p.dislikedPatterns??[]].map(s=>"Less "+s),
    ...result.requiredIds.map(id=>"Keep "+name(id)),...result.excludedIds.map(id=>"Skip "+name(id)),
    ...[...h.requiredSubtypes??[],...h.requiredCategories??[]].map(s=>"Include "+s),
    ...[...h.excludedCategories??[],...h.excludedSubtypes??[],...h.excludedColours??[],...h.excludedPatterns??[]]
      .map(s=>"No "+(s==="skirt"?"skirts":s.toLowerCase())),
    h.noCrops&&"No crop tops",h.noSleeveless&&"No sleeveless pieces",...h.coverage??[],
  ];
  return details.filter(Boolean).join(" · ")||"Any eligible outfit";
}
