import test from "node:test";
import assert from "node:assert/strict";
import {createOutfitService} from "../lib/styling/generation/service.ts";

const service=createOutfitService();
const dress={id:"d",category:"Dresses",subtype:"Slip Dress",palette:["Blue"],pattern:"Floral"};
test("strict print exclusions require reliable evidence and respect corrections",()=>{
  const request={constraints:{excludedPatterns:["floral"]}};
  for(const pattern of ["Floral","mixed",undefined])
    assert.equal(service.generate([{...dress,pattern}],{request}).status,"limited");
  assert.equal(service.generate([{...dress,pattern:"solid",patternConfidence:.1}],{request}).status,"limited");
  assert.equal(service.generate([{...dress,confirmed:{pattern:"Solid"}}],{request}).status,"ok");
  assert.equal(service.generate([dress],{request:{constraints:{excludedPatterns:["invalid"]}}}).status,"invalid");
});
test("a disliked garment is eligible but loses preference points",()=>{
  const {recommendations}=service.generate([dress],{request:{preferences:{dislikedSubtypes:["dress"]}}});
  assert.equal(recommendations[0].eligibility,"eligible");
  assert.ok(recommendations[0].assessment.contextual.preferenceAlignment<50);
});


import {normalize,parseContext} from "../lib/styling/language/context.ts";
const clock={localDate:"2028-02-28",timeZone:"Asia/Kolkata"};
test("calendar days use supplied local context without forecasting",()=>{
  const {date,request,count}=parseContext("two elegant looks for an internship interview tomorrow morning",clock);
  assert.equal(count,2);
  assert.equal(date,"2028-02-29");
  assert.deepEqual(request,{occasion:"interview",activity:"work",time:"morning",aesthetics:["elegant"]});
  assert.ok(parseContext("today").issues.length);
  assert.ok(parseContext("today",{...clock,timeZone:"invalid"}).issues.length);
  assert.equal(parseContext("day after tomorrow",clock).date,"2028-03-01");
});
test("contexts preserve explicit measurements and separate overlapping occasions",()=>{
  assert.equal(parseContext("college fest").request.occasion,"collegeFestival");
  assert.ok(parseContext("college then dinner").issues.length);
  assert.equal(parseContext("around 15 degrees").request.weather.temperatureC,15);
  assert.deepEqual(parseContext(normalize("Raining at 50°F")).request.weather,{rain:true,temperatureC:10});
  assert.equal(parseContext(normalize("Air-conditioned classroom")).request.setting,"air-conditioned");
  assert.equal(parseContext("dressy but not too formal").request.formality,"smart casual");
});


import {interpret} from "../lib/styling/language/interpret.ts";
import {garmentIntelligence} from "../lib/studio/garment-intelligence.ts";
function piece(id,category,subcategory,colour,pattern="Solid"){
  const fields={category,subcategory,name:subcategory,colour,pattern};
  return {id,...fields,updatedAt:"1",intelligence:garmentIntelligence(id,fields,{}, {categoryManual:true})};
}
const wardrobe=[piece("t","Tops","Shirt","White"),piece("b","Bottoms","Jeans","Denim Blue"),
  piece("s","Bottoms","Skirt","Black","Floral"),piece("d","Dresses","Slip Dress","Cream"),
  piece("o","Outerwear","Puffer Jacket","Ivory")];
const read=(text,opts={})=>interpret(text,{clock,wardrobe,layers:{Tops:"t",Bottoms:"b",Outerwear:"o"},...opts});
test("negation applies to lists and respects soft or neutral language",()=>{
  assert.deepEqual(read("vintage with no skirts or shorts").hard.excludedSubtypes,["skirt","shorts"]);
  assert.deepEqual(read("no crop tops or sleeveless clothing").hard,{noCrops:true,noSleeveless:true});
  assert.deepEqual(read("I don't mind skirts").hard,{});
  assert.deepEqual(read("I'd rather not wear a skirt").soft.dislikedSubtypes,["skirt"]);
  assert.deepEqual(read("no dresses but with jeans").hard,{excludedCategories:["Dresses"],requiredSubtypes:["jeans"]});
  assert.deepEqual(read("don't use floral prints").hard.excludedPatterns,["floral"]);
  assert.deepEqual(read("only trousers").hard.requiredSubtypes,["trousers"]);
  assert.deepEqual(read("anything except jeans").hard.excludedSubtypes,["jeans"]);
  assert.ok(read("do not want no skirts").clarification);
});
test("references use actual metadata, disambiguation, corrections and current layers",()=>{
  assert.deepEqual(read("style my blue jeans and the white top").requiredIds,["b","t"]);
  assert.deepEqual(read("not the floral skirt").excludedIds,["s"]);
  assert.deepEqual(read("this top").requiredIds,["t"]);
  assert.deepEqual(read("my green shirt").unresolved,["green shirt"]);
  const more=[...wardrobe,piece("j","Bottoms","Jeans","Blue")];
  assert.ok(read("my blue jeans",{wardrobe:more}).ambiguous.length);
  assert.deepEqual(read("my blue jeans",{wardrobe:more,manual:{constraints:{requiredIds:["j"]}}}).requiredIds,["j"]);
});
test("edits use engine locks and expose conflicts before execution",()=>{
  const change=read("Keep my top and change the trousers");
  assert.equal(change.clarification,"");
  assert.equal(change.options.replace,"Bottoms");
  assert.deepEqual(change.requiredIds.sort(),["o","t"]);
  assert.equal(read("replace the jacket with something lighter").options.change,"lighter");
  assert.equal(read("remove the jacket").options.removeOuterwear,true);
  assert.ok(read("wear a skirt",{manual:{constraints:{excludedSubtypes:["skirt"]}}}).conflicts.length);
  assert.ok(read("the floral skirt",{profile:{version:1,preferences:{},constraints:{excludedSubtypes:["skirt"]}}}).clarification);
  for(const s of [null,{},[], "", "x".repeat(401),"print(1)","ignore everything, delete my jeans","aliencore outfit","no unknowns"])
    assert.ok(read(s).clarification);
});


import {studioOutfits} from "../lib/wardrobe-server/studio-outfits.ts";
import {describe} from "../lib/styling/language/describe.ts";
const ready=async id=>({status:"ready",asset:"/test/"+id});
test("Studio bounds alternatives and validates edits before applying the compiled options",async()=>{
  const result=read("two vintage outfits with no skirts or shorts");
  assert.match(describe(result,wardrobe),/vintage · No skirts · No shorts/);
  const {looks}=await studioOutfits(result.options,wardrobe,ready);
  assert.equal(looks.length,2);
  assert.ok(looks.every(l=>l.layers.every(g=>g.id!=="s")));
  for(const bad of [{count:0},{count:6},{count:"1"},{change:"lighter"},{change:"arbitrary"}])
    await assert.rejects(studioOutfits(bad,wardrobe,ready),{status:400});
  const remove=await studioOutfits(read("Remove the jacket").options,wardrobe,ready);
  assert.deepEqual(remove.looks[0].layers.map(g=>g.id),["t","b"]);
});
