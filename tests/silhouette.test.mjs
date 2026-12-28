import assert from "node:assert/strict";
import test from "node:test";
import calibration from "../lib/fitting/avatar.json" with {type:"json"};
import { describeShape, shapeFromIntelligence } from "../lib/styling/shape.ts";
import { garmentIntelligence } from "../lib/studio/garment-intelligence.ts";
const top=(subtype,props={})=>({id:"t",category:"Tops",subtype,...props});
const bottom=(subtype,props={})=>({id:"b",category:"Bottoms",subtype,...props});

test("cut, construction, sleeve volume and torso ease remain independent",()=>{
  const a=describeShape(top("Pleated peplum blouse",{fit:"fitted",sleeveType:"Puff",silhouette:"asymmetric structured"}));
  assert.equal(a.cut,"peplum");
  assert.equal(a.sleeveVolume,1);
  assert.equal(a.structure,"structured");
  assert.ok(a.asymmetric && a.flare && a.torsoVolume<.2 && a.details.includes("pleated"));
  assert.equal(describeShape(bottom("Midi skirt")).rise,null);
  assert.equal(describeShape(bottom("Wide-leg jeans")).lowerVolume,.9);
  assert.equal(describeShape(top("Longline top")).sleeve,null);
  assert.equal(describeShape(top("Top")).confidence,0);
});
test("only verified avatar landmarks yield normalized spans, never fit labels",()=>{
  const geometry={avatarVersion:calibration.version,garmentId:"t",targetLandmarks:{
    bust:[[.2,.24],[.8,.24]],waist:[[.7,.3],[.1,.3]],hem:[[.3,.35],[.7,.39]]}};
  const s=describeShape(top("Top",{geometry}));
  assert.equal(s.spans.bust,.6);
  assert.equal(s.spans.waist,null);
  assert.equal(s.fit,null);
  assert.ok(s.asymmetric);
  assert.equal(s.hemY,.37);
  assert.equal(describeShape(bottom("Skirt",{geometry})).hemY,null);
  assert.equal(describeShape(top("Top",{geometry:{...geometry,avatarVersion:"old"}})).spans.bust,null);
});
test("effective user features survive conflicting geometry and model attributes",()=>{
  const data=garmentIntelligence("t",{name:"My top",category:"Tops",subcategory:"Top",fit:"Slim",
    garmentLength:"Waist length",neckline:"Square",sleeveType:"Thin straps"},
    {attributes:{fit:{value:"Oversized",kind:"observable"}}},{categoryManual:true});
  const before=structuredClone(data);
  const shape=describeShape(shapeFromIntelligence(data,{status:"ready",asset:"local",result:{
    avatarVersion:calibration.version,structure:{fit:"oversized",garmentLength:"cropped"}}}));
  assert.deepEqual([shape.fit,shape.length,shape.neckline,shape.sleeve],["slim","waist","square","thin straps"]);
  assert.deepEqual(data,before);
});
