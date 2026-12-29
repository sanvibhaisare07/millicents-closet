import test from "node:test";
import assert from "node:assert/strict";
import { styleProfileStore, emptyProfile } from "../lib/styling/profile.ts";
import { fixedWeather } from "../lib/styling/request.ts";

function storage() {
  const map=new Map();
  return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
}
test("preferences persist through a new service, removal and neutral reset",()=>{
  const local=storage(), service=styleProfileStore(local);
  assert.deepEqual(service.read(),emptyProfile());
  service.update({preferences:{colours:["Sage"],comfortC:[17,25]},constraints:{noCrops:true}});
  const next=styleProfileStore(local);
  assert.equal(next.read().constraints.noCrops,true);
  next.remove("preferences","colours");
  assert.deepEqual(service.read().preferences,{comfortC:[17,25]});
  assert.deepEqual(next.reset(),emptyProfile());
  assert.deepEqual(service.read(),emptyProfile());
});
test("legacy explicit fields import without changing saved looks or reviving after reset",()=>{
  const local=storage(),service=styleProfileStore(local);
  const old=JSON.stringify({saved:[{}],preferences:{favoriteStyles:["Y2K","unknown"],favoriteColours:["Grey"],avoidColours:["Black"]}});
  local.setItem("millicent-closet-profile-v2",old);
  assert.deepEqual(service.read().preferences,{colours:["Grey"],aesthetics:["y2k"],dislikedColours:["Black"]});
  service.reset();
  assert.deepEqual(service.read(),emptyProfile());
  assert.equal(local.getItem("millicent-closet-profile-v2"),old);
});
test("bad changes, damaged records and future schemas never silently drop exclusions",()=>{
  const local=storage(),service=styleProfileStore(local);
  service.update({constraints:{noCrops:true}});
  for(const patch of [{constraints:{noCrops:0}},{constraints:{noCrop:true}},{preferences:{comfortC:[22,14]}},
      {preferences:{aesthetics:["unrecognised"]}},{constraints:{excludedIds:[null]}}])
    assert.throws(()=>service.update(patch));
  assert.equal(service.read().constraints.noCrops,true);
  for (const raw of ["{","null",'{"version":3}']) {
    local.setItem("millicent-style-profile",raw);
    assert.throws(()=>service.read());
    assert.throws(()=>service.update({preferences:{}}));
    assert.equal(local.getItem("millicent-style-profile"),raw);
  }
  service.reset();
});
test("weather provider supplies isolated manual fixtures without a location",async()=>{
  const source=fixedWeather({temperatureC:26});
  (await source.read()).temperatureC=0;
  assert.equal((await source.read()).temperatureC,26);
  assert.equal(await fixedWeather().read(),undefined);
});

import { eligibility,resolveContext } from "../lib/styling/constraints.ts";
import { evidence } from "../lib/styling/evidence.ts";
const top=(subtype,props={})=>({id:"t",category:"Tops",subtype,...props});
const lower=(subtype,props={})=>({id:"b",category:"Bottoms",subtype,...props});
const outer=(subtype,props={})=>({id:"o",category:"Outerwear",subtype,...props});
const tee=top("Fitted tee",{palette:["Cream"],pattern:"Solid",garmentLength:"waist",sleeveLength:"short"});
const jeans=lower("Straight-leg jeans",{waistRise:"high",garmentLength:"full",palette:["Navy"],pattern:"Solid"});
const pair=[tee,jeans];
const judge=(items,constraints,extra={},profile)=>eligibility(evidence(items),{constraints,...extra},profile);
test("strict clothing, colour, coverage and slot exclusions override scores",()=>{
  for(const [item,rules] of [[top("Cropped tee"),{noCrops:true}],[top("Camisole"),{noSleeveless:true}],
    [lower("Pleated mini skirt"),{excludedSubtypes:["Skirts"]}],[jeans,{excludedCategories:["Bottoms"]}],
    [tee,{excludedIds:["t"]}],[{...tee,palette:[{name:"Cream",proportion:.9},{name:"Black",proportion:.1}]},{excludedColours:["Black"]}]])
    assert.equal(judge([item],rules).status,"ineligible");
  assert.equal(judge(pair,{coverage:["full-length","no-midriff"]}).status,"eligible");
  assert.equal(judge([top("Crop top"),lower("Low-rise jeans")],{coverage:["no-midriff"]}).status,"ineligible");
});
test("unreliable metadata never silently satisfies restrictions",()=>{
  for(const [item,rules] of [[top(),{noCrops:true}],[top(),{noSleeveless:true}],[lower(),{excludedSubtypes:["skirt"]}],
    [{...jeans,evidenceQuality:.2},{excludedSubtypes:["skirt"]}],[tee,{requiredSeasons:["summer"]}],
    [{...tee,colourConfidence:.1},{excludedColours:["Black"]}],[top("Tank"),{excludedColours:["Navy"]}]]){
    const r=judge([item],rules);
    assert.equal(r.status,"uncertain");
    assert.ok(r.uncertain[0].action);
  }
  assert.equal(judge([{...tee,colourConfidence:.1,confirmed:{primary:"Black"}}],{excludedColours:["Black"]}).status,"ineligible");
});
test("temporary soft overrides never weaken persistent hard rules",()=>{
  const profile={version:1,preferences:{colours:["Black"]},constraints:{excludedSubtypes:["skirt"],noCrops:true}};
  const before=structuredClone(profile);
  const request={preferences:{colours:["White"],subtypes:["skirt"]},constraints:{noCrops:false}};
  const resolved=resolveContext(request,profile);
  assert.deepEqual(resolved.preferences.colours,["White"]);
  assert.ok(resolved.constraints.noCrops);
  const check=eligibility(evidence(pair),request,profile);
  assert.ok(check.requiresResolution && check.conflicts.some(c=>c.kind==="hard-vs-soft"));
  assert.deepEqual(profile,before);
});
test("identify contradictions, missing candidates and unavailable pieces separately",()=>{
  const kinds=(c,inventory)=>judge(pair,c,{inventory}).conflicts.map(f=>f.kind);
  assert.ok(kinds({requiredSubtypes:["Jacket"],excludedCategories:["Outerwear"]}).includes("contradiction"));
  assert.ok(kinds({requiredIds:["t"],excludedIds:["t"]}).includes("contradiction"));
  assert.deepEqual(kinds({requiredIds:["o"]},pair),["unavailable"]);
  assert.deepEqual(kinds({requiredIds:["o"]},[...pair,outer("Jacket")]),["violation"]);
  assert.ok(kinds({requiredCategories:["Outerwear"]},pair).includes("insufficient-options"));
});

import {occasionFactors,occasions} from "../lib/styling/occasion.ts";
import {climateFactors} from "../lib/styling/climate.ts";
const comfy=[top("Oversized hoodie"),lower("Sweatpants",{fit:"relaxed"})];
const light=[top("Camisole",{material:"Light linen"}),lower("Shorts")];
const cold=[top("Heavy sweater"),jeans,outer("Puffer jacket")];
test("all occasions resolve, suit ranges overlap and coordinated layers change formality",()=>{
  assert.equal(Object.keys(occasions).length,27);
  const rate=(items,occasion)=>occasionFactors(evidence(items),{occasion},{});
  for(const key of Object.keys(occasions)) assert.ok(rate(pair,key).event);
  assert.ok(rate(comfy,"college").occasionCompatibility>rate(comfy,"interview").occasionCompatibility);
  assert.ok(rate([...pair,outer("Blazer")],"presentation").outline[1]>rate(pair,"presentation").outline[1]);
  assert.equal(rate(pair,{name:"Review",activity:"work",range:["casual","formal"]}).formalityCompatibility,94);
});
test("multiple requested aesthetics retain distinct evidence and canonical IDs",()=>{
  const x=occasionFactors(evidence(comfy),{aesthetics:["feminine","streetwear"]},{});
  assert.deepEqual(x.matches.map(m=>m.style),["feminine","streetwear"]);
  assert.ok(x.matches[1].score>x.matches[0].score);
});
const climate=(items,weather,context={},prefs={})=>climateFactors(evidence(items),{weather,...context},prefs);
test("actual and apparent temperatures override seasons and honour comfort ranges",()=>{
  assert.ok(climate(light,{temperatureC:33}).weatherCompatibility>climate(cold,{temperatureC:33}).weatherCompatibility);
  assert.ok(climate(light,{temperatureC:0}).weatherCompatibility<climate(cold,{temperatureC:0}).weatherCompatibility);
  const q=climate(pair,{temperatureC:30,feelsLikeC:18},{season:"winter"});
  assert.equal(q.climate,"mild");
  assert.equal(q.seasonalCompatibility,null);
  assert.equal(climate(pair,{temperatureC:27},{},{comfortC:[23,29]}).climate,"mild");
  assert.equal(climate(pair,undefined,{season:"summer"}).weatherCompatibility,null);
  assert.equal(climate(pair,{humidityPercent:90,temperatureC:25}).climate,"hot");
  assert.throws(()=>climate(pair,{humidityPercent:110}),RangeError);
});
test("rain, wind, mixed settings, layering and comfort use separate evidence",()=>{
  const jacket=[...light,outer("Cardigan")];
  assert.ok(climate(jacket,{rain:true,windKph:29}).weatherCompatibility>climate(light,{rain:true,windKph:29}).weatherCompatibility);
  assert.equal(climate(light,{rain:true},{setting:"indoors"}).weatherCompatibility,null);
  assert.equal(climate(light,undefined,{setting:"air-conditioned"}).climate,"cool");
  assert.ok(climate(jacket,{conditions:"hot"},{setting:"mixed"}).removable);
  assert.equal(climate(light,undefined,{},{comfort:["shorts","sleeveless"]}).comfortSuitability,95);
  assert.ok(climate(jacket,undefined,{},{layering:"minimal"}).comfortSuitability<50);
});
