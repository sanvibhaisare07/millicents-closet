import {studies74} from "./silhouette-cases.mjs";
import { evaluateStyling, evaluateWardrobeStyling } from "../lib/styling/evaluate.ts";
import { cases as colours } from "./styling-cases.mjs";
import { evaluateCompatibility } from "../lib/styling/compatibility.ts";
import {evaluateSilhouette as assess} from "../lib/styling/silhouette.ts";
import { aesthetics, proportions, stylingContext } from "../lib/styling/proportion.ts";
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

function ratio(...items){
  const notes={positiveFactors:[],potentialConflicts:[],suggestedAdjustments:[]};
  return {...proportions(items.map(describeShape),notes),...notes};
}
test("waist alignment, overlap and intentional gaps preserve construction",()=>{
  const high=bottom("High-rise jeans"), low=bottom("Low-rise jeans");
  assert.equal(ratio(top("Crop top"),high).waistRelation,"aligned");
  const gap=ratio(top("Micro-cropped top"),low);
  assert.equal(gap.waistRelation,"exposed");
  assert.deepEqual(gap.potentialConflicts,[]);
  assert.ok(gap.lengthCompatibility>=80);
  const long=ratio(top("Longline shirt"),bottom("High-rise shorts"));
  assert.equal(long.waistRelation,"deep overlap");
  assert.ok(long.suggestedAdjustments.some(s=>s.includes("front tuck")));
  assert.ok(long.proportionBalance<70);
  assert.equal(ratio(top("Hip-length peplum blouse"),high).tuck,"avoid");
  assert.equal(ratio(top("Corset"),low).lengthCompatibility,null);
});
test("contrast and consistent volumes can both be coherent",()=>{
  for (const [t,b] of [["Fitted tank","Wide-leg trousers"],["Oversized sweater","Baggy jeans"],
    ["Fitted tee","Skinny jeans"],["Structured blouse","Flowing skirt"]])
    assert.ok(ratio(top(t),bottom(b)).volumeCompatibility>=80,t);
  assert.ok(ratio(top("Puff sleeve top"),bottom("Straight jeans")).proportionBalance);
});
test("context is a soft, optional lens with evidence and no automatic bonus",()=>{
  const look=[top("Oversized hoodie"),bottom("Baggy jeans")].map(describeShape);
  assert.equal(aesthetics.length,16);
  assert.equal(stylingContext(look).detected,"streetwear");
  assert.equal(stylingContext(look).score,null);
  assert.ok(stylingContext(look,"streetwear").score>stylingContext(look,"tailored").score);
  assert.ok(stylingContext([top("Cropped top"),bottom("Low-rise jeans")].map(describeShape),"y2k").score>90);
  assert.ok(stylingContext([top("Corset"),bottom("Flowing maxi skirt")].map(describeShape),"romantic").score>90);
});

const outer=(subtype,props={})=>({id:"o",category:"Outerwear",subtype,...props});
const dress=(subtype,props={})=>({id:"d",category:"Dresses",subtype,...props});
const ready={status:"ready",asset:"local"};
test("necklines, open fronts and sleeves retain separate evidence",()=>{
  const blouse=top("Puff-sleeve blouse",{fit:"fitted",neckline:"Square",sleeveLength:"long"});
  const blazer=outer("Blazer",{fit:"fitted",opening:"open",sleeveLength:"short"});
  const open=assess([blouse,blazer]), closed=assess([blouse,{...blazer,opening:"closed"}]);
  assert.ok(open.layout.estimatedChestCoverage<closed.layout.estimatedChestCoverage);
  assert.ok(open.necklineCompatibility>closed.necklineCompatibility);
  assert.match(open.explanation,/puff sleeves may bunch/);
  assert.ok(open.potentialConflicts.some(t=>t.includes("cuffs")));
  assert.ok(open.physicalFeasibility<50);
  assert.equal(assess([blouse,outer("Vest")]).sleeveCompatibility,null);
  assert.equal(assess([blouse,bottom("Skirt")]).sleeveCompatibility,null);
  assert.ok(assess([top("Turtleneck"),blazer]).positiveFactors.some(t=>t.includes("lapels")));
  assert.ok(assess([top("Off-shoulder blouse"),blazer]).constructionWarnings.length);
});
test("outer structures and hem relations distinguish short, sleeveless, roomy and long",()=>{
  for(const name of ["Shrug","Bolero","Cropped jacket","Denim jacket","Leather jacket","Blazer",
    "Cardigan","Puffer jacket","Waistcoat","Vest","Hoodie","Coat","Trench coat"]){
    const r=assess([dress("Mini dress"),outer(name)]);
    assert.ok(r.layout.kind && r.layout.kind!=="jacket",name);
  }
  const mini=dress("Bodycon mini dress");
  assert.equal(assess([mini,outer("Shrug")]).layout.opening,"open");
  assert.match(assess([mini,outer("Long coat",{opening:"closed"})]).explanation,/conceal/);
  const sweater=top("Chunky sweater");
  assert.ok(assess([sweater,outer("Fitted jacket")]).constructionWarnings.length);
  const aligned=assess([top("Camisole"),bottom("High-rise trousers"),outer("Cropped jacket")]);
  assert.ok(aligned.positiveFactors.some(t=>t.includes("high-rise waistband")));
});
test("hard Studio constraints are separate from soft construction concerns",()=>{
  assert.throws(()=>assess([top("Top"),dress("Slip dress")]),RangeError);
  assert.throws(()=>assess([bottom("Shorts"),dress("Overalls")]),RangeError);
  assert.throws(()=>assess([top("Top"),top("Blouse")]),RangeError);
  assert.deepEqual(assess([outer("Jacket"),dress("Dungarees"),top("Tee")]).layout.order,["t","d","o"]);
  assert.throws(()=>assess([top("Top")],{weights:{proportionBalance:-1}}),RangeError);
});
test("preview readiness never changes aesthetic scoring and warnings are preserved",()=>{
  const items=[top("Fitted tee",{fitting:ready}),bottom("Wide-leg jeans",{fitting:ready})];
  const base=assess(items), warn=assess([{...items[0],warnings:["Check hem"]},items[1]]);
  assert.equal(base.previewReadiness.status,"ready");
  assert.equal(warn.previewReadiness.status,"ready with warnings");
  for (const status of ["failed","unsupported","unavailable","queued","ready"]) {
    const other=assess([{...items[0],fitting:{status,message:"Review"}},items[1]]);
    assert.equal(other.overall,base.overall);
    assert.equal(other.previewReadiness.available,false);
    assert.equal(other.previewReadiness.warnings[0].message,"Review");
  }
});
test("insufficient evidence, lower quality, optional weights and canonical order",()=>{
  const a=assess([top(),bottom()]);
  assert.equal(a.status,"insufficient");
  assert.equal(a.confidence,0);
  const look=[top("Oversized hoodie"),bottom("Baggy jeans")];
  const score=assess(look), weak=assess(look.map(g=>({...g,evidenceQuality:.15})));
  assert.equal(score.overall,weak.overall);
  assert.ok(score.confidence>weak.confidence);
  assert.deepEqual(score,assess([...look].reverse()));
  assert.ok(assess(look,{context:"streetwear"}).overall>assess(look,{context:"classic"}).overall);
});

test("combined evaluation counts modules once and abstains on absent evidence",()=>{
  const items=[top("Fitted tee",{palette:["Navy"]}),bottom("Baggy jeans",{palette:["Grey"]})];
  const result=evaluateStyling(items);
  assert.deepEqual(result.colour,evaluateCompatibility(items));
  assert.deepEqual(result.silhouette,assess(items));
  assert.equal(result.overall,Math.round((result.colour.overall+result.silhouette.overall)/2));
  assert.equal(evaluateStyling(items,{moduleWeights:{colour:0}}).overall,result.silhouette.overall);
  const noColour=evaluateStyling(items.map(g=>({...g,palette:[]})));
  assert.equal(noColour.overall,result.silhouette.overall);
  assert.equal(noColour.status,"partial");
  assert.ok(noColour.confidence<result.confidence);
  assert.throws(()=>evaluateStyling(items,{moduleWeights:{colour:0,silhouette:0}}),RangeError);
});
test("expose actual competing print evidence without penalising all print pairs",()=>{
  for (const c of colours.slice(120,140)) {
    const result=evaluateStyling(c.items);
    assert.equal(result.reviewPrints,result.colour.potentialConflicts.some(t=>t.includes("compete in density")));
    if (result.reviewPrints) assert.match(result.explanation,/^The .* compete in density/);
  }
  const striped=evaluateStyling(colours[130].items);
  assert.equal(striped.colour.overall,79);
  assert.equal(striped.colour.patternCompatibility,40);
  assert.equal(striped.reviewPrints,true);
});
test("real schema integration respects confirmed fields and unavailable previews",()=>{
  const selection=[["Tops","Blouse","Fitted","Cream"],["Bottoms","Jeans","Oversized","Navy"]]
    .map(([category,subcategory,fit,colour],i)=>({intelligence:garmentIntelligence(String(i),
      {name:subcategory,category,subcategory,fit,colour},{},{categoryManual:true}),fitting:i?ready:{status:"failed"}}));
  const before=structuredClone(selection);
  const r=evaluateWardrobeStyling(selection);
  assert.equal(r.previewReadiness.status,"unavailable");
  assert.equal(r.silhouette.layers[0].fit,"fitted");
  assert.equal(r.colour.layers[0].palette[0].name,"Cream");
  assert.deepEqual(selection,before);
});

test("220 unique studies retain input, independent slots, confidence bounds and explanation order",()=>{
  assert.equal(studies74.length,220);
  assert.equal(new Set(studies74.map(s=>JSON.stringify(s.items))).size,220);
  const before=structuredClone(studies74);
  for(const {id,items,context} of studies74){
    const r=evaluateStyling(items,{context});
    assert.deepEqual(r,evaluateStyling([...items].reverse(),{context}),id);
    assert.equal(r.silhouette.layers.length,items.length,id);
    assert.ok(r.explanation && r.silhouette.explanation,id);
    for(const n of [r.overall,r.confidence,r.silhouette.overall,r.silhouette.confidence,
      r.physicalFeasibility,...Object.keys(r.silhouette.weights).map(k=>r.silhouette[k])])
      assert.ok(n===null || (Number.isInteger(n) && n>=0 && n<=100),id);
  }
  assert.deepEqual(studies74,before);
});
