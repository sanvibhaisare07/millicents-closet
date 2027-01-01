// node --experimental-strip-types tests/stylist-evaluate.mjs [--cache]
// The optional cache stores model signals for this fixed public corpus only.
import {spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {isDeepStrictEqual as eq} from "node:util";
import assert from "node:assert/strict";
import {sets} from "./language-cases.mjs";
import {frozen} from "./stylist-held-out.mjs";
import {garmentIntelligence} from "../lib/studio/garment-intelligence.ts";
import {interpret} from "../lib/styling/language/interpret.ts";
import {advanced,hybrid} from "../lib/styling/language/hybrid.ts";
import {project,validateProposal} from "../lib/styling/language/provider.ts";
import {studioOutfits} from "../lib/wardrobe-server/studio-outfits.ts";

const file=readFileSync(new URL("stylist-held-out.mjs",import.meta.url),"utf8").replaceAll("\r","");
assert.equal(createHash("sha1").update("blob "+Buffer.byteLength(file)+"\0"+file).digest("hex"),"8d0cde55e7bbbf267fe92a6f774212dab9204a93");
const old=new Set(Object.values(sets).flat().map(([s])=>s));
assert.equal(new Set(frozen.map(x=>x.text)).size,340);
assert.ok(frozen.every(x=>!old.has(x.text)));
const dir=".millicent-data/phase8-2/";
mkdirSync(dir,{recursive:true});
const path=dir+"model.json";
if(!process.argv.includes("--cache")){
  const child=spawnSync(process.env.PYTHON??(process.platform==="win32"?".venv/Scripts/python.exe":"python3"),
    ["-m","cv_service.stylist_benchmark","fashion","--stdin"],{encoding:"utf8",env:{...process.env,PYTHONUTF8:"1"},
      input:frozen.map(x=>JSON.stringify(x.text)).join("\n")+"\n",timeout:180000});
  if(child.status!==0)throw Error(child.stderr||child.error);
  writeFileSync(path,JSON.stringify(child.stdout.trim().split("\n").map(l=>JSON.parse(l))));
}
const signals=JSON.parse(readFileSync(path,"utf8"));
assert.equal(signals.length,frozen.length);
const projections=signals.map(p=>project(p,"fashion"));
const times=signals.map(p=>p.elapsedMs).sort((a,b)=>a-b);
const target=frozen.filter(x=>x.goal);
console.log("model",JSON.stringify({valid:projections.filter(p=>validateProposal(p,"fashion")).length,
  goals:target.filter(x=>signals[frozen.indexOf(x)].goal===x.goal).length,total:target.length,
  p50:times[170],p95:times[323]}));
function piece(id,category,subcategory,colour,pattern="Solid"){
  const name=colour+" "+subcategory,fields={name,colour,category,subcategory,pattern,
    garmentLength:category==="Tops"?"Hip":"Full",sleeveLength:subcategory==="Corset"?"Sleeveless":"Long"};
  return {...fields,id,updatedAt:"1",intelligence:garmentIntelligence(id,fields,{}, {categoryManual:true})};
}
const wardrobe=[piece("c","Tops","Corset","Black"),piece("t","Tops","Shirt","White"),piece("v","Tops","Blouse","Cream"),
  piece("w","Tops","Sweater","Cream"),piece("j","Bottoms","Jeans","Denim Blue"),piece("p","Bottoms","Trousers","Tan"),
  piece("s","Bottoms","Skirt","Black","Floral"),piece("h","Bottoms","Denim Shorts","Blue"),piece("d","Dresses","Dress","Blue"),
  piece("o","Outerwear","Coat","Tan"),piece("l","Outerwear","Jacket","Blue")];
const validIds=new Set(wardrobe.map(g=>g.id));
const fit=async id=>({status:"ready",asset:"/fit/"+id});
const sorted=a=>[...a??[]].sort();
function legal(l,x,layers){
  const ids=l.layers.map(g=>g.id),has=id=>ids.includes(id),h=x.hard??{};
  const banned={shorts:"h",skirt:"s"};
  return ids.every(id=>validIds.has(id))&&(x.ids??[]).every(has)&&(!x.replace||!has(layers[x.replace]))&&
    !(h.excludedSubtypes??[]).some(s=>has(banned[s]))&&!(h.excludedCategories??[]).some(c=>l.layers.some(g=>g.role===c))&&
    !(h.excludedPatterns&&has("s"))&&!(h.excludedColours&&(has("c")||has("s")))&&
    !(h.noSleeveless&&has("c"))&&(!h.requiredSubtypes||has("p"))&&
    (has("d")||(["t","c","v","w"].some(has)&&["s","j","p","h"].some(has)));
}
const cache=new Map();
for(const mode of ["baseline","rules","hybrid"]){
  const results={},errors=[],stats={looks:0,unsafe:0,fabricated:0,adopted:0,consulted:0,failedStops:0};
  for(const [i,x] of frozen.entries()){
    const layers=x.empty?{}:x.partial?{Tops:"t"}:{Tops:"t",Bottoms:"j",Outerwear:"o"};
    const context={wardrobe,layers,clock:{localDate:"2027-01-01",timeZone:"Asia/Kolkata"},
      manual:x.manual?{constraints:{excludedSubtypes:["skirt"]}}:{}};
    const r=mode==="baseline"?interpret(x.text,context):mode==="rules"?advanced(x.text,context):
      await hybrid(x.text,context,{id:"fashion",available:async()=>true,suggest:async()=>projections[i]});
    const q=r.request,c={...r.hard};delete c.requiredIds;
    if(r.source==="model")stats.adopted++;
    if(r.diagnostics?.state==="ok")stats.consulted++;
    if([...r.requiredIds,...r.excludedIds].some(id=>!validIds.has(id)))stats.fabricated++;
    const failed=[];
    function check(name,ok){
      const a=results[name]??=[0,0];a[1]++;if(ok)a[0]++;else failed.push(name);
    }
    check("intent",r.intent===(x.intent??"generate"));
    check("occasion",q.occasion===x.occasion);
    check("aesthetic",eq(sorted(q.aesthetics),sorted(x.a)));
    check("hard",eq(c,x.hard??{}));
    check("resolution",eq(sorted(r.requiredIds),sorted(x.ids))&&!!r.unresolved.length===(x.stop==="unresolved"));
    check("ambiguity",!!r.ambiguous.length===(x.stop==="ambiguous"));
    if(x.goal)check("subjective",!!r.goals?.includes(x.goal));
    if(x.neg||x.hard)check("negation",eq(c,x.hard??{})&&(!x.dislike||r.soft.dislikedSubtypes?.includes(x.dislike)));
    if(x.stop==="unsupported")check("unsupported",r.intent==="unsupported"&&!!r.clarification);
    check("details",(!x.inferred||r.inferredOccasion===x.occasion)&&(!x.prefer||r.soft.subtypes?.includes(x.prefer))&&
      (!x.formality||q.formality===x.formality)&&(!x.palette||r.soft.palette===x.palette)&&
      (!x.setting||q.setting===x.setting)&&(!x.layering||r.soft.layering===x.layering)&&
      (!x.count||r.options.count===x.count)&&(!x.replace||r.options.replace===x.replace));
    let ok=!!r.clarification===!!x.stop;
    if(x.stop&&!r.clarification)stats.failedStops++;
    if(!r.clarification&&r.intent!=="explain"){
      const key=JSON.stringify(r.options);
      if(!cache.has(key))cache.set(key,await studioOutfits(r.options,wardrobe,fit));
      const {looks}=cache.get(key);
      stats.looks+=looks.length;
      const bad=looks.filter(l=>!legal(l,x,layers)).length;
      stats.unsafe+=bad;
      ok=ok&&!!looks.length&&!bad&&looks.length<=(x.count??5);
    }
    check("end",ok&&!failed.length);
    if(failed.length)errors.push({i,text:x.text,failed,message:r.clarification,hard:c,intent:r.intent});
  }
  console.log(mode,JSON.stringify({results,stats}));
  writeFileSync(dir+mode+".json",JSON.stringify({results,stats,errors},null,2));
  if(mode==="hybrid"&&(stats.unsafe||stats.fabricated||stats.failedStops))process.exitCode=1;
}
