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
