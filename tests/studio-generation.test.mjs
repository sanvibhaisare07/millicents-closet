import assert from "node:assert/strict";
import test from "node:test";
import {garmentIntelligence} from "../lib/studio/garment-intelligence.ts";
import {studioOutfits} from "../lib/wardrobe-server/studio-outfits.ts";

function saved(id,category,subcategory,colour){
  const fields={category,subcategory,name:subcategory,colour};
  return {id,updatedAt:"v1",intelligence:garmentIntelligence(id,fields,{}, {categoryManual:true})};
}
const wardrobe=[saved("t","Tops","Shirt","White"),saved("b","Bottoms","Jeans","Denim Blue"),
  saved("s","Bottoms","Skirt","Black"),saved("d","Dresses","Slip Dress","Cream"),
  saved("u","Tops","Tank Top","Sage"),saved("o","Outerwear","Coat","Tan")];
const ready=async id=>({status:"ready",asset:"/api/garments/"+id+"/fitting?asset=1"});
const ids=look=>look.layers.map(l=>l.id);

test("Studio uses current wardrobe intelligence, temporary and stored restrictions and ready assets",async()=>{
  const profile={version:1,preferences:{palette:"neutral"},constraints:{excludedIds:["t"]}};
  const request={occasion:"college",aesthetics:["minimalist"],weather:{temperatureC:30},
    constraints:{requiredIds:["b"],excludedCategories:["Outerwear"]}};
  const {looks}=await studioOutfits({profile,request},wardrobe,ready);
  assert.deepEqual(looks.map(ids),[["u","b"]]);
  assert.match(looks[0].explanation,/jeans/i);
  assert.deepEqual(looks[0].layers[1],{id:"b",role:"Bottoms",updatedAt:"v1",asset:(await ready("b")).asset});
  assert.ok(!("assessment" in looks[0]));
  const blocked=await studioOutfits({profile,request},wardrobe,async id=>id==="b"?{status:"failed"}:ready(id));
  assert.deepEqual(blocked.looks,[]);
  assert.match(blocked.message,/fitted/);
});
test("regeneration skips previous signatures, completion and replacement retain other layers",async()=>{
  const {looks}=await studioOutfits({},wardrobe,ready);
  assert.ok(looks.length>1 && looks.length<=5);
  const more=await studioOutfits({skipSignatures:looks.map(l=>l.signature)},wardrobe,ready);
  assert.ok(more.looks.every(l=>!looks.some(old=>old.signature===l.signature)));
  const selected={Tops:"t",Bottoms:"b",Outerwear:"o"};
  const change=await studioOutfits({selected,replace:"Tops"},wardrobe,ready);
  assert.deepEqual(change.looks.map(ids),[["u","b","o"]]);
  const remove=await studioOutfits({selected,replace:"Outerwear",removeOuterwear:true},wardrobe,ready);
  assert.deepEqual(remove.looks.map(ids),[["t","b"]]);
  const complete=await studioOutfits({selected:{Bottoms:"b"}},wardrobe,ready);
  assert.ok(complete.looks.length && complete.looks.every(l=>ids(l).includes("b")));
});
test("Studio rejects injected candidates, overrides, malformed requests and reports shortages",async()=>{
  for(const input of [{preview:"ignore"},{wardrobe},{budget:9000},{request:{occasion:"unknown"}}])
    await assert.rejects(studioOutfits(input,wardrobe,ready),{status:400});
  assert.match((await studioOutfits({},[],ready)).message,/Add garments/);
  assert.match((await studioOutfits({},wardrobe.slice(0,1),ready)).message,/top and a bottom/);
  const result=await studioOutfits({request:{constraints:{requiredIds:["t"],excludedIds:["t"]}}},wardrobe,ready);
  assert.equal(result.looks.length,0);
  assert.ok(result.message);
});

import {prepareLook} from "../lib/studio/prepare-look.ts";
const catalog=wardrobe.map(g=>({...g,category:g.intelligence.category.value,
  metadata:{subcategory:g.intelligence.subtype.value}}));
const load=async layer=>ready(layer.id);
test("prepare a complete outfit in rank order and skip failed images without mixing layers",async()=>{
  const first=await studioOutfits({selected:{Tops:"t",Bottoms:"b"}},wardrobe,ready);
  const second=await studioOutfits({selected:{Dresses:"d"}},wardrobe,ready);
  const looks=[first.looks[0],second.looks[0]], signal=new AbortController().signal;
  const broken=async layer=>layer.id==="b"?Promise.reject(Error("404")):load(layer);
  const r=await prepareLook(looks,0,1,catalog,signal,broken);
  assert.equal(r.selection.Dresses,"d");
  assert.equal(r.fits.has("t"),false);
  assert.equal(r.index,0);
  assert.equal(r.looks.length,1);
  await assert.rejects(prepareLook(looks,0,1,catalog,signal,async()=>({status:"failed"})),/unchanged/);
  await assert.rejects(prepareLook(looks,0,1,catalog.slice(1),signal,load),/wardrobe changed/);
});
test("aborted image loads cannot commit an old selection",async()=>{
  const c=new AbortController(),{looks}=await studioOutfits({},wardrobe,ready);
  await assert.rejects(prepareLook(looks,0,1,catalog,c.signal,async l=>{
    c.abort();
    return load(l);
  }),{name:"AbortError"});
});

const noShorts={constraints:{excludedSubtypes:["shorts"]}};
test("shorts are a binding subtype exclusion, including confirmed variants and locked pieces",async()=>{
  for(const label of ["Shorts","Denim Shorts","Bermuda Shorts","Tailored Shorts","Cargo Shorts",
    "Biker Shorts","Athletic Shorts","Mid-Thigh Shorts","RELAXED shorts","Fitted Shorts","Very Short Shorts","Casual Shorts"]){
    const shorts=saved("short","Bottoms",label,"Black");
    const items=[wardrobe[0],shorts];
    const blocked=await studioOutfits({request:noShorts},items,ready);
    assert.deepEqual(blocked.looks,[],label);
    const locked=await studioOutfits({request:noShorts,selected:{Bottoms:"short"}},items,ready);
    assert.match(locked.message,/required .*shorts.*conflicts.*shorts/i);
    assert.equal((await studioOutfits({},items,ready)).looks.length,1);
  }
});
test("no shorts permits trousers and jeans, respects corrections and abstains on uncertain bottoms",async()=>{
  const checks=async bottom=>studioOutfits({request:noShorts},[wardrobe[0],bottom],ready);
  for(const label of ["Jeans","Trousers","Cropped Trousers","Full-length Trousers","Straight Jeans"]){
    const bottom=saved("b","Bottoms",label,"Black");
    assert.equal((await checks(bottom)).looks.length,1,label);
  }
  const unknown=saved("x","Bottoms",undefined,"Grey");
  assert.equal((await checks(unknown)).looks.length,0);
  const fields={category:"Bottoms",subcategory:"Jeans",name:"Denim Shorts",colour:"Blue"};
  const analysis={prediction:{category:"Bottoms",subcategory:"Denim Shorts",reviewReason:"Low confidence",scores:[]}};
  const entry=categoryManual=>({id:"x",updatedAt:"r",intelligence:garmentIntelligence("x",fields,analysis,{categoryManual})});
  assert.equal((await checks(entry(false))).looks.length,0);
  assert.equal((await checks(entry(true))).looks.length,1);
  fields.subcategory="Cargo Shorts";
  fields.name="Jeans";
  assert.equal((await checks(entry(true))).looks.length,0);
});
test("combined bans hold during completion, regeneration and bottom replacement",async()=>{
  const items=[...wardrobe,saved("short","Bottoms","Cargo Shorts","Khaki"),
    saved("pants","Bottoms","Cropped Trousers","Charcoal")];
  const request={constraints:{excludedSubtypes:["skirt","shorts"],excludedCategories:["Dresses","Outerwear"]}};
  const first=await studioOutfits({request,selected:{Tops:"t"}},items,ready);
  assert.ok(first.looks.length);
  const more=await studioOutfits({request,skipSignatures:first.looks.map(l=>l.signature)},items,ready);
  assert.ok(more.looks.length);
  for(const l of [...first.looks,...more.looks])assert.ok(["b","pants"].includes(ids(l)[1]));
  const swap=await studioOutfits({request,selected:{Tops:"t",Bottoms:"b"},replace:"Bottoms"},items,ready);
  assert.deepEqual(swap.looks.map(ids),[["t","pants"]]);
});
