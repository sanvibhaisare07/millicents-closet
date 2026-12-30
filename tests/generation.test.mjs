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
