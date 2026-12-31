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
