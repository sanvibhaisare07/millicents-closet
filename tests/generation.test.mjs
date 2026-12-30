import assert from "node:assert/strict";
import test from "node:test";
import {prepare} from "../lib/styling/generation/input.ts";
import {garmentIntelligence} from "../lib/studio/garment-intelligence.ts";

const item=(id,category,subtype,colour,props={})=>({id,category,subtype,palette:[colour],pattern:"Solid",...props});
const top=item("t","Tops","Relaxed shirt","Cream",{garmentLength:"waist",sleeveLength:"long"});
const tank=item("s","Tops","Cropped tank top","Black");
const jeans=item("b","Bottoms","Straight jeans","Denim Blue",{waistRise:"high",garmentLength:"full"});
const skirt=item("k","Bottoms","Mini skirt","Pink");
const coat=item("o","Outerwear","Blazer","Grey",{opening:"open"});
const dress=item("d","Dresses","Midi dress","Sage");
const closet=[top,tank,jeans,skirt,coat,dress];
const restrict=constraints=>({request:{constraints}});
const ready=g=>({...g,fitting:{status:"ready",asset:"/local/"+g.id}});

test("filter effective wardrobe corrections and retain reasons without mutation",()=>{
  const saved={intelligence:garmentIntelligence("a",{category:"Tops",subcategory:"Tee",name:"Tee",colour:"Black"},
    {palette:[{name:"Cream",hex:"#EDE5CD",proportion:1}]},{categoryManual:true})};
  const entries=[...closet,saved,{...skirt,id:"?",evidenceQuality:.12},{...dress,id:"off",available:false}];
  const before=structuredClone(entries);
  const p=prepare(entries,restrict({excludedSubtypes:["skirt"],excludedColours:["Black"]}));
  assert.deepEqual(p.groups.Tops.map(g=>g.id),["t"]);
  assert.equal(p.exclusions.find(g=>g.id==="?").reasons[0].kind,"uncertain");
  assert.ok(p.exclusions.some(g=>g.id==="off"));
  assert.deepEqual(entries,before);
});
test("contradictory or absent anchors and locked replacement produce structured conflicts",()=>{
  for(const ids of [["s","t"],["d","b"],["d","t"],["missing"]])
    assert.ok(prepare(closet,restrict({requiredIds:ids})).conflicts.length);
  assert.ok(prepare(closet,{mode:"replace",replace:"Tops",selected:{Tops:"t",Bottoms:"b"},lockedIds:["t"]}).conflicts.length);
  assert.ok(prepare(closet,{mode:"complete",selected:{Bottoms:"b"}}).pins.has("b"));
});
test("input guards, unavailable previews and preference conflicts",()=>{
  for(const options of [{budget:0},{count:NaN},{mode:"style"},{selected:{Dresses:"b"}},
    {request:{occasion:"bogus"}},{request:{weather:{temperatureC:NaN}}},{diversity:2}])
    assert.throws(()=>prepare(closet,options));
  assert.throws(()=>prepare([top,top]));
  assert.equal(prepare([ready(top),jeans],{mode:"preview"}).eligible,1);
  assert.equal(prepare(closet,{request:{preferences:{subtypes:["skirt"]}},
    profile:{version:1,preferences:{},constraints:{excludedSubtypes:["skirt"]}}}).conflicts[0].kind,"hard-vs-soft");
});

import {search,signature} from "../lib/styling/generation/search.ts";
const find=(entries,options={})=>search(prepare(entries,options),options);
test("enumerate every complete structure once, independent of wardrobe order",()=>{
  const a=find(closet);
  assert.equal(a.space,10);
  assert.equal(new Set(a.candidates.map(c=>c.key)).size,10);
  assert.deepEqual(find([...closet].reverse()),a);
  for(const items of [[],[top],[jeans],[coat]]) assert.equal(find(items).space,0);
  assert.equal(find([dress,coat]).space,2);
  assert.equal(find(closet,restrict({requiredIds:["t","b"]})).space,2);
  assert.equal(find(closet,restrict({requiredIds:["o"]})).space,5);
  const bib={...dress,subtype:"Overalls"};
  assert.equal(find([top,bib],restrict({requiredIds:["t","d"]})).space,1);
});
test("replace one slot, remove a layer, complete a partial outfit or skip a signature",()=>{
  const selected=Object.freeze({Tops:"t",Bottoms:"b",Outerwear:"o"});
  const change={mode:"replace",selected,replace:"Bottoms"};
  assert.deepEqual(find(closet,change).candidates.map(c=>c.key),[signature([top,skirt,coat])]);
  assert.equal(find(closet,{...change,replace:"Outerwear",removeOuterwear:true}).candidates[0].key,signature([top,jeans]));
  assert.equal(find(closet,{mode:"complete",selected:{Bottoms:"b"}}).space,4);
  assert.equal(find(closet,{mode:"alternative",selected}).candidates.length,9);
  assert.equal(find(closet,{mode:"complete",selected:{Dresses:"d"},...restrict({requiredCategories:["Outerwear"]})}).space,1);
  assert.equal(find(closet,{...change,...restrict({requiredSubtypes:["trousers"]})}).space,0);
});
test("bounded search samples without replacement and honors all pinned slots",()=>{
  const many=Array.from({length:120},(_,i)=>({...closet[i%6],id:String(i)}));
  const o={budget:101,...restrict({requiredIds:["2"]})};
  const results=find(many,o);
  assert.equal(results.exhaustive,false);
  assert.equal(new Set(results.candidates.map(c=>c.key)).size,101);
  assert.ok(results.candidates.every(c=>c.items.some(g=>g.id==="2")));
  assert.deepEqual(find([...many].reverse(),o),results);
});

import {candidate,diversify,priorities} from "../lib/styling/generation/rank.ts";
import {evaluationCache} from "../lib/styling/generation/cache.ts";
function ranked(items,o={},store=evaluationCache()){
  const plan=prepare(items,o), {options,weights}=priorities(plan,o);
  const {evaluate,stats}=store.session(plan,options);
  const pool=search(plan,o).candidates.map(c=>candidate(c.key,c.items,evaluate(c.items),plan,weights));
  return {winners:diversify(pool,plan.count,o.diversity),stats,weights,options};
}
test("priorities adjust module weights without a second pattern or aesthetic score",()=>{
  const base=ranked(closet);
  for(const request of [{occasion:"interview"},{weather:{temperatureC:35}},{aesthetics:["streetwear"]}])
    assert.ok(ranked(closet,{request}).weights.context>base.weights.context);
  const result=ranked(closet,{weights:{silhouette:0,context:0,confidence:0,feasibility:0}});
  assert.ok(result.winners.every(({candidate:c})=>c.rank.score===c.rank.components.colour));
});
test("diversity ignores locks and collapses repeated bases and identical styling",()=>{
  const locked=ranked([top,tank,jeans],restrict({requiredIds:["b"]})).winners;
  assert.equal(locked.length,2);
  assert.equal(locked[1].diversity.shared,0);
  const same=[top,jeans,{...top,id:"copy"},coat];
  assert.equal(ranked(same).winners.length,1);
  assert.equal(ranked(same,{diversity:0}).winners.length,4);
  assert.deepEqual(ranked(closet).winners,ranked([...closet].reverse()).winners);
});
test("bounded evaluations reuse unchanged candidates and invalidate context and affected layers",()=>{
  const cache=evaluationCache(12);
  assert.equal(ranked(closet,{},cache).stats.misses,10);
  assert.equal(ranked(closet,{},cache).stats.hits,10);
  const changed=[{...top,confirmed:{primary:"Red"}},...closet.slice(1)];
  assert.deepEqual(ranked(changed,{},cache).stats,{hits:6,misses:4});
  const result=ranked(changed,{request:{occasion:"college"}},cache);
  assert.equal(result.stats.misses,10);
  assert.equal(cache.size(),12);
  assert.equal(ranked(changed,restrict({excludedColours:["Red"]}),cache).stats.hits,0);
  cache.clear();
  assert.equal(cache.size(),0);
});

import {createOutfitService} from "../lib/styling/generation/service.ts";
const service=createOutfitService();
test("shared service never violates a prohibition, mutates inputs or leaks mutable cache results",()=>{
  const before=structuredClone(closet);
  const options={mode:"style",...restrict({requiredIds:["b"],excludedSubtypes:["skirt"],excludedColours:["Black"]})};
  const result=service.generate(closet,options);
  assert.equal(result.status,"ok");
  for(const r of result.recommendations) {
    assert.deepEqual(r.garmentIds.slice(0,2),["t","b"]);
    assert.ok(r.assessment.mayRecommend);
    assert.equal(r.eligibility,"eligible");
    assert.match(service.explain(r),/jeans/);
    assert.ok(r.layers.every(l=>r.selection[l.role]===l.id));
  }
  const copy=structuredClone(result.recommendations);
  result.recommendations[0].assessment.colour.layers[0].palette.length=0;
  assert.deepEqual(service.generate([...closet].reverse(),options).recommendations,copy);
  assert.deepEqual(closet,before);
  assert.equal(service.generate(closet,{...options,profile:{version:1,preferences:{},constraints:{excludedIds:["b"]}}}).status,"limited");
});
test("preview policies distinguish pending, partial, unresolved, unknown and known warnings",()=>{
  const partial=[ready(top),{...jeans,fitting:{status:"failed",message:"Review hem"}}];
  const r=service.generate(partial).recommendations[0];
  assert.equal(r.preview.partial,true);
  assert.deepEqual(r.preview.unresolved,["b"]);
  assert.equal(service.preview(r).warnings[0].message,"Review hem");
  assert.equal(r.layers[1].asset,undefined);
  assert.match(r.explanation,/Preview unavailable/);
  assert.equal(service.generate(partial,{preview:"require"}).conflicts[0].kind,"preview");
  for(const fitting of [{status:"queued"},{status:"ready"},{status:"ready",asset:"x",needsInputChange:true}])
    assert.equal(service.generate([top,{...jeans,fitting}]).recommendations[0].preview.available,false);
  const readyOnly=service.generate([...partial,ready(dress)],{mode:"preview"});
  assert.deepEqual(readyOnly.recommendations.map(x=>x.garmentIds),[["d"]]);
  const pool=[top,ready({...top,id:"zz"}),ready(jeans)];
  assert.equal(service.generate(pool,{preview:"prefer"}).recommendations[0].selection.Tops,"zz");
});
test("completion and replacement preserve all other roles and compare the requested attribute",()=>{
  const selected={Tops:"t",Bottoms:"b",Outerwear:"o"};
  const puffer={...coat,subtype:"Puffer jacket"};
  const options=[top,tank,jeans,puffer,{...coat,id:"light",subtype:"Cardigan"}];
  const changed=service.replace(options,selected,"Outerwear",{change:"lighter"}).recommendations[0];
  assert.deepEqual(changed.selection,{...selected,Outerwear:"light"});
  assert.match(changed.explanation,/lower estimated warmth/);
  assert.deepEqual(service.replace(options,selected,"Outerwear",{removeOuterwear:true}).recommendations[0].garmentIds,["t","b"]);
  assert.equal(service.replace(options,selected,"Outerwear",{change:"more-formal"}).status,"limited");
  const known=[top,jeans,{...coat,subtype:"Hoodie"},{...coat,id:"blazer"}];
  assert.equal(service.replace(known,selected,"Outerwear",{change:"more-formal"}).recommendations[0].selection.Outerwear,"blazer");
  assert.equal(service.replace(options,selected,"Bottoms").conflicts[0].kind,"replacement");
  const plain=service.replace([{...top,pattern:"Floral"},tank,jeans],{Tops:"t",Bottoms:"b"},"Tops",{change:"solid"});
  assert.equal(plain.recommendations[0].selection.Tops,"s");
  assert.ok(service.complete(closet,{Dresses:"d"},restrict({requiredCategories:["Outerwear"]})).recommendations[0].selection.Outerwear);
});
test("structured failures are distinct from weak results and missing metadata",()=>{
  assert.equal(service.generate([]).conflicts[0].kind,"structure");
  assert.equal(service.generate(closet,{count:0}).status,"invalid");
  assert.equal(service.generate(closet,restrict({requiredIds:["missing"]})).conflicts[0].kind,"unavailable");
  assert.equal(service.generate([top,skirt],restrict({excludedSubtypes:["Skirt"]})).status,"limited");
  const weak=service.generate([top,{...jeans,evidenceQuality:.15}],restrict({excludedSubtypes:["Skirt"]}));
  assert.equal(weak.conflicts[0].kind,"uncertain");
  assert.equal(service.generate([dress],{mode:"best"}).recommendations.length,1);
});

test("mismatched fit records and malformed restrictions cannot establish readiness or eligibility",()=>{
  for(const result of [{garmentId:"foreign"},{avatarVersion:"retired"},{structure:{category:"Dresses"}}]){
    const entries=[ready(top),{...jeans,fitting:{status:"ready",asset:"/x",result}}];
    const r=service.generate(entries).recommendations[0];
    assert.equal(r.preview.available,false);
    assert.deepEqual(r.preview.uncertain,["b"]);
    assert.equal(service.generate(entries,{preview:"require"}).status,"limited");
  }
  assert.equal(service.generate([{...dress,fitting:{status:"ready",asset:"  "}}],{mode:"preview"}).status,"limited");
  assert.equal(service.generate(closet,restrict({requiredIds:"b"})).status,"invalid");
  assert.equal(service.generate(closet,{request:{constraints:[]}}).status,"invalid");
});
test("scarce inventories and unknown bottom types never weaken the request",()=>{
  for(const entries of [[],[top],[jeans],[coat],[top,coat],[jeans,coat]])
    assert.equal(service.generate(entries).status,"limited");
  assert.equal(service.generate([{...dress,subtype:"Jumpsuit"}]).status,"ok");
  assert.equal(service.generate([dress],restrict({requiredCategories:["Outerwear"]})).status,"limited");
  assert.equal(service.generate([top,{...skirt,subtype:undefined}],restrict({excludedSubtypes:["skirt"]})).status,"limited");
  const options={request:{occasion:"interview",aesthetics:["minimalist"],weather:{temperatureC:34},
    constraints:{excludedColours:["Black"]}}};
  for(const r of service.generate([top,jeans,coat],options).recommendations){
    assert.match(r.explanation,/Avoids Black/);
    assert.ok(r.assessment.contextual.positiveFactors.every(note=>r.explanation.includes(note)));
  }
});
