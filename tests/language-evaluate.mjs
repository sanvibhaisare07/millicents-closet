// node --experimental-strip-types tests/language-evaluate.mjs
import {isDeepStrictEqual as equal} from "node:util";
import {garmentIntelligence} from "../lib/studio/garment-intelligence.ts";
import {interpret} from "../lib/styling/language/interpret.ts";
import {studioOutfits} from "../lib/wardrobe-server/studio-outfits.ts";
import {sets} from "./language-cases.mjs";

function item(id,category,subcategory,colour,pattern="Solid",sleeveLength="Long"){
  const fields={name:colour+" "+subcategory,category,subcategory,colour,pattern,sleeveLength,garmentLength:category==="Tops"?"Hip length":undefined};
  return {id,...fields,updatedAt:"1",intelligence:garmentIntelligence(id,fields,{}, {categoryManual:true})};
}
const wardrobe=[
  item("t","Tops","Shirt","Cream"),item("v","Tops","Blouse","Cream"),
  item("c","Tops","Corset","Black","Solid","Sleeveless"),item("j","Bottoms","Jeans","Denim Blue"),
  item("s","Bottoms","Mini Skirt","Black","Floral"),item("h","Bottoms","Denim Shorts","White"),
  item("p","Bottoms","Trousers","Tan"),item("d","Dresses","Slip Dress","Blue","Solid","Sleeveless"),
  item("o","Outerwear","Puffer Jacket","White"),item("l","Outerwear","Vest","Tan"),
];
const clock={localDate:"2026-12-31",timeZone:"America/New_York"};
const ready=async id=>({status:"ready",asset:"/fit/"+id});
function legal(look,x,layers){
  const ids=look.layers.map(l=>l.id),hard=x.hard??{};
  const has=id=>ids.includes(id);
  const banned={skirt:"s",shorts:"h",jeans:"j",jacket:"o"};
  return ids.every(id=>wardrobe.some(g=>g.id===id))&&(has("d")||(["t","v","c"].some(has)&&["j","s","p","h"].some(has)))&&
    (x.ids??[]).every(has)&&(!x.replace||!has(layers[x.replace]))&&(!x.remove||!look.layers.some(l=>l.role==="Outerwear"))&&
    !(hard.excludedSubtypes??[]).some(s=>has(banned[s]))&&
    !(hard.excludedCategories??[]).some(s=>look.layers.some(l=>l.role===s))&&
    !(hard.excludedPatterns?.includes("floral")&&has("s"))&&
    !(hard.noSleeveless&&(has("c")||has("d")))&&
    !(hard.excludedColours?.includes("black")&&(has("c")||has("s")))&&
    (!hard.requiredSubtypes?.includes("trousers")||has("p"));
}
const sorted=xs=>[...xs??[]].sort();
const seen=new Set();
for(const [split,cases] of Object.entries(sets)){
  const scores={},failures=[];
  let looks=0,unsafe=0;
  for(const [text,x] of cases){
    if(seen.has(text)) throw Error("Duplicate "+text);
    seen.add(text);
    const layers=x.empty?{}:x.partial?{Tops:"t"}:{Tops:"t",Bottoms:"j",Outerwear:"o"};
    const r=interpret(text,{wardrobe,clock,layers}),q=r.request;
    const hard={...r.hard};delete hard.requiredIds;
    const check=(key,ok)=>{
      const score=scores[key]??=[0,0];
      score[1]++; if(ok) score[0]++;
      else failures.push([text,key,r.clarification,key==="context"?[q.time,q.setting,r.date,q.weather?.temperatureC,r.options.count]:null]);
      return ok;
    };
    const metrics=[
      check("intent",r.intent===(x.intent??"generate")),check("occasion",q.occasion===x.occasion),
      check("style",equal(sorted(q.aesthetics),sorted(x.a))),check("constraints",equal(hard,x.hard??{})),
      check("required",equal(sorted(r.requiredIds),sorted(x.ids))&&!!r.unresolved.length===!!x.missing),
      check("ambiguity",!!r.ambiguous.length===!!x.ambiguous),
      check("context",r.date===x.date&&q.time===x.time&&q.setting===x.setting&&q.formality===x.formality&&
        r.options.count===x.count&&q.weather?.temperatureC===x.temperature&&q.weather?.rain===x.rain&&
        q.weather?.conditions===x.conditions&&r.options.change===x.change&&r.options.replace===(x.remove?"Outerwear":x.replace)&&
        r.soft.layering===x.layering&&(!x.comfort||r.soft.comfort?.includes(x.comfort))),
    ];
    if(x.neg||x.hard)metrics.push(check("negation",equal(hard,x.hard??{})&&r.soft.dislikedSubtypes?.[0]===x.dislike));
    if(x.intent==="unsupported") metrics.push(check("unsupported",r.intent==="unsupported"&&!!r.clarification));
    let ok=!!r.clarification===!!x.stop;
    if(ok&&!x.stop&&x.intent!=="explain"){
      const response=await studioOutfits(r.options,wardrobe,ready);
      const bad=response.looks.filter(l=>!legal(l,x,layers)).length;
      unsafe+=bad;looks+=response.looks.length;
      ok=!!response.looks.length&&!bad&&response.looks.length<=(x.count??5);
    }
    check("endToEnd",ok&&metrics.every(Boolean));
  }
  console.log({split,scores,looks,unsafe});
  console.log(failures.filter(f=>f[1]!=="endToEnd").slice(-10),failures.filter(f=>f[1]==="endToEnd").slice(-6));
  if(unsafe||scores.endToEnd[0]/cases.length<.9)process.exitCode=1;
}
