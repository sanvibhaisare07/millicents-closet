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

import { evaluateStyling,evaluateWardrobeStyling } from "../lib/styling/evaluate.ts";
import { evaluateContext } from "../lib/styling/context.ts";
import { garmentIntelligence } from "../lib/studio/garment-intelligence.ts";
test("the same outfit changes across events and personal preferences independently of style quality",()=>{
  const compare=request=>evaluateStyling(comfy,{request});
  const neutral=compare({}), formal=compare({occasion:"formal",inventory:comfy}), casual=compare({occasion:"college"});
  assert.equal(neutral.contextual.overall,null);
  assert.ok(neutral.overall>0 && casual.contextual.overall>formal.contextual.overall);
  assert.equal(formal.overall,casual.overall);
  assert.ok(formal.contextual.conflicts.some(c=>c.kind==="insufficient-options"));
  const profile={...emptyProfile(),preferences:{colours:["Cream"],patterns:["solid"],rises:["high"]}};
  const a=evaluateContext(pair,{profile});
  const b=evaluateContext(pair,{profile,request:{preferences:{colours:["Black"],patterns:["floral"],rises:["low"]}}});
  assert.ok(a.overall>b.overall);
  assert.match(a.explanation,/Cream/);
  assert.equal(a.overall,a.preferenceAlignment);
});
test("contextual weights, missing evidence and temporary formality are independent",()=>{
  const options={request:{formality:"more formal",weather:{temperatureC:35}},profile:{...emptyProfile(),preferences:{formality:["casual"]}}};
  const out=evaluateContext(pair,{...options,contextWeights:{weatherCompatibility:0}});
  assert.equal(out.overall,out.formalityCompatibility);
  assert.deepEqual(out.occasion.target,[3]);
  assert.throws(()=>evaluateContext(pair,{contextWeights:{weatherCompatibility:-1}}));
  const none=evaluateContext([top()],{request:{weather:{temperatureC:5}}});
  assert.equal(none.weatherCompatibility,null);
  assert.equal(none.confidence,0);
});
test("strict failures and compromises are visible even when aesthetics score highly",()=>{
  const request={constraints:{requiredIds:["o"]},weather:{temperatureC:37}};
  const first=evaluateStyling(cold,{request});
  assert.ok(first.contextual.conflicts.some(x=>x.kind==="compromise"));
  assert.ok(first.mayRecommend);
  const blocked=evaluateStyling(cold,{request,profile:{...emptyProfile(),constraints:{excludedIds:["o"]}}});
  assert.equal(blocked.overall,first.overall);
  assert.equal(blocked.mayRecommend,false);
  assert.match(blocked.explanation,/excluded/);
  assert.equal(evaluateStyling([top()],{request:{constraints:{noSleeveless:true}}}).mayRecommend,false);
});
test("wardrobe integration respects corrected properties and keeps warnings separate",()=>{
  const items=pair.map((g,i)=>({intelligence:garmentIntelligence(g.id,{category:g.category,name:g.subtype,
    subcategory:g.subtype,colour:i?"Blue":"Cream",styleTags:["Vintage"]},{},{categoryManual:true}),
    fitting:{status:i?"failed":"ready",asset:i?undefined:"local",message:i?"Review hem":undefined}}));
  const before=structuredClone(items);
  const r=evaluateWardrobeStyling(items,{request:{aesthetics:["vintage","minimalist"],constraints:{excludedColours:["Black"]}}});
  assert.equal(r.previewReadiness.available,false);
  assert.equal(r.eligibility,"eligible");
  assert.ok(r.contextual.occasion.matches[0].tagged);
  assert.deepEqual(items,before);
});

test("contradictory required IDs are identified even outside the selected layers",()=>{
  const other={...top("Crop top"),id:"other"};
  const inventory=[...pair,other];
  for(const constraints of [{requiredIds:["t","other"]},{requiredIds:["other"],noCrops:true}]){
    assert.ok(judge(pair,constraints,{inventory}).conflicts.some(c=>c.kind==="contradiction"));
  }
});
test("weak palette evidence lowers contextual confidence without changing soft taste",()=>{
  const options={request:{preferences:{colours:["Cream"]}}};
  const good=evaluateContext(pair,options);
  const weak=evaluateContext(pair.map(g=>({...g,colourConfidence:.1})),options);
  assert.equal(good.overall,weak.overall);
  assert.ok(good.confidence>weak.confidence);
});

import { contextualCases } from "./context-cases.mjs";
test("300 fixed contextual studies are deterministic, bounded and preserve inputs",()=>{
  const original=structuredClone(contextualCases);
  assert.equal(contextualCases.length,300);
  assert.equal(new Set(contextualCases.map(({items,request,profile})=>JSON.stringify([items,request,profile]))).size,300);
  for(const {items,id,request,profile} of contextualCases) {
    const result=evaluateStyling(items,{request,profile});
    assert.deepEqual(result,evaluateStyling([...items].reverse(),{request,profile}),id);
    const c=result.contextual;
    for(const value of [c.overall,c.confidence,...Object.keys(c.weights).map(k=>c[k])])
      assert.ok(value==null || (Number.isInteger(value) && value>=0 && value<=100),id);
    if(c.eligibility!=="eligible") assert.equal(result.mayRecommend,false,id);
    if(c.overall!=null) assert.ok(c.explanation.length>0,id);
  }
  assert.deepEqual(contextualCases,original);
});

test("a work preset surfaces the dress-code gap and respects an explicit casual override",()=>{
  const items=[top("Tank top"),lower("Denim shorts"),outer("Denim jacket")];
  const interview=evaluateContext(items,{request:{occasion:"interview"}});
  const casual=evaluateContext(items,{request:{occasion:"interview",formality:"casual"}});
  assert.ok(interview.occasionCompatibility<casual.occasionCompatibility);
  assert.match(interview.explanation,/more casual than the target for an interview/);
  assert.doesNotMatch(casual.explanation,/more casual than/);
  assert.equal(interview.eligibility,"eligible");
});
