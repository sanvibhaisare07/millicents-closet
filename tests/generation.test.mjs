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
