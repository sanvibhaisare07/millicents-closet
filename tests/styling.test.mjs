import { cases, expectations } from "./styling-cases.mjs";
import { selectGarment, availableLayers } from "../lib/studio/outfits.ts";
import { evaluateCompatibility as rate, evaluateWardrobe } from "../lib/styling/compatibility.ts";
import { colourPair, wheelGroups } from "../lib/styling/harmony.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { describeColour, deltaE, hueGap } from "../lib/styling/colour.ts";
import { fromIntelligence, prepareGarment } from "../lib/styling/garment.ts";
import { garmentIntelligence } from "../lib/studio/garment-intelligence.ts";

const top = (colour, pattern = "Solid") => ({id:"t", category:"Tops", palette:[colour], pattern});
const bottom = colour => ({...top(colour),id:"b",category:"Bottoms"});

test("sRGB, D65 Lab, perceptual distance and wraparound hue", () => {
  const red = describeColour("#f00"), white = describeColour({rgb:[255,255,255]});
  assert.ok(Math.abs(red.lab[0]-53.24)<.02);
  assert.equal(red.hue,0);
  assert.equal(red.saturation,1);
  assert.equal(white.hue,null);
  assert.equal(white.temperature,null);
  assert.equal(describeColour({hex:"#ff0000",confidence:.1}).temperature,null);
  assert.equal(hueGap(355,5),10);
  assert.equal(deltaE([12,3,4],[12,0,0]),5);
  assert.equal(describeColour("invalid"),null);
  assert.equal(describeColour({rgb:[0,-1,45]}),null);
  assert.equal(describeColour("denim").hex,"#627B9C");
  assert.equal(describeColour("Burgundy").tone,"dark");
  assert.ok(describeColour("Sage").muted);
});

test("wardrobe projection keeps the measured palette intact and honours user corrections", () => {
  const palette = [{name:"Black",hex:"#161616",proportion:.7},{name:"Blue",hex:"#225588",proportion:.3}];
  const data = garmentIntelligence("id",{name:"Blouse",category:"Tops",colour:"Cream",
    secondaryColours:["Burgundy"],pattern:"Floral"},{palette},{categoryManual:true});
  const before = structuredClone(data);
  const garment = prepareGarment(fromIntelligence(data));
  assert.deepEqual(garment.palette.map(s=>s.name),["Cream","Burgundy"]);
  assert.equal(garment.pattern,"floral");
  assert.equal(garment.palette[0].confidence,1);
  assert.deepEqual(data,before);
  const unknown = prepareGarment({...top("Black"),confirmed:{primary:"undetermined"}});
  assert.deepEqual(unknown.palette,[]);
});

test("coverage drops specks, preserves accents and normalises incomplete measurements", () => {
  const item = prepareGarment({...bottom("Black"),palette:[
    {name:"Pink",proportion:.01},{name:"White",proportion:.14},{name:"Navy",proportion:.75}]});
  assert.deepEqual(item.palette.map(c=>c.role),["dominant","accent"]);
  assert.equal(item.palette.reduce((s,c)=>s+c.coverage,0),1);
  assert.ok(item.estimated);
  assert.ok(prepareGarment(top("Cream","Plaid")).missing.includes("secondary print colours"));
});

const coat = (c,opening) => ({ ...top(c),category:"Outerwear",id:"o",opening });
const dress = (c,p) => ({ ...top(c,p),category:"Dresses",id:"d" });
const pair = (a,b) => colourPair(describeColour(a),describeColour(b));

test("harmony types use actual hue, lightness, saturation and three distinct hues", () => {
  for (const [x,y,type] of [
    ["Navy","Blue","monochromatic"],["#ff0000","#ff7700","analogous"],
    ["#ff0000","#00ffff","complementary"],["Cream","Ivory","tonal"],["Black","White","neutrals"],
    ["Black","Red","neutral and accent"],["#ff0000","#00ff00","colour blocking"],
    ["Black","Cream","light and dark"],["Olive","Sage","muted"],
    ["Blush","Lavender","pastels"],["Olive","Beige","earth tones"],["Burgundy","Emerald","jewel tones"],
    ["Denim Blue","Brown","denim"],
  ]) assert.ok(pair(x,y).types.includes(type),type);
  const wheel = (...list) => wheelGroups(list.map(c=>({colour:describeColour(c),share:1/3})));
  assert.deepEqual(wheel("#f00","#0f0","#00f"),["triadic"]);
  assert.deepEqual(wheel("#f00","#00ff80","#0080ff"),["split-complementary"]);
  assert.deepEqual(wheel("#f00","#0f0","#777"),[]);
});

test("light-dark neutrals and accents have no forbidden pair or universal wheel bonus", () => {
  for (const [a,b] of [["Black","Navy"],["Black","Brown"],["Navy","Cream"],["Olive","Denim"],
    ["Burgundy","Charcoal"],["Brown","Beige"],["Sage","Cream"]])
    assert.ok(rate([top(a),bottom(b)]).overall>=65,a+b);
  assert.ok(rate([top("Red"),bottom("Ivory")]).overall>rate([top("#f00"),bottom("#0ff")]).overall);
  assert.ok(rate([top("#f00"),bottom("#0ff")]).potentialConflicts.length);
});

test("a printed palette is weighted, small accents cannot swamp the base", () => {
  const floral = part => ({...top("Cream","Floral"),subtype:"Blouse", palette:[
    {name:"Cream",proportion:.8-part},{name:"Sage",proportion:.2},{name:"Burgundy",proportion:part}]});
  const skirt = {...bottom("Burgundy"),subtype:"Skirt"};
  const result = rate([floral(.14),skirt]);
  assert.match(result.explanation,/burgundy accent in the blouse/);
  assert.equal(result.layers[0].palette.length,3);
  assert.ok(Math.abs(rate([floral(.03),skirt]).overall-rate([floral(0),skirt]).overall)<4);
  assert.doesNotMatch(rate([floral(.03),skirt]).explanation,/repeats/);
});

test("pattern mixing depends on scale, contrast, density and shared colours", () => {
  const striped = {...top("Navy","Stripes"),scale:.8,density:1,contrast:1};
  const plaid = {...bottom("Red"),pattern:"Plaid",scale:.8,density:1,contrast:1};
  const competing = rate([striped,plaid]);
  const related = rate([striped,{...plaid,scale:.1,density:.4,palette:["Navy"]}]);
  assert.ok(related.patternCompatibility>competing.patternCompatibility+30);
  assert.match(competing.explanation,/compete/);
  assert.ok(related.positiveFactors.some(x=>x.includes("share a repeated colour")));
  for (const pattern of ["Floral","Checks","Polka Dots","Animal Print","Geometric","Graphic Print",
    "Abstract","Colour-blocked","Mixed"])
    assert.equal(rate([top("White",pattern),bottom("Grey")]).patternCompatibility,92,pattern);
});

test("uncertainty changes confidence independently and missing evidence is explicit", () => {
  const selection=[top("Navy"),bottom("White")];
  const strong=rate(selection), weak=rate(selection.map(g=>({...g,colourConfidence:.15})));
  assert.equal(strong.overall,weak.overall);
  assert.ok(strong.confidence>weak.confidence);
  assert.equal(rate([{...selection[0],pattern:undefined},selection[1]]).patternCompatibility,null);
  const none=rate([{id:"a",category:"Tops"},{id:"b",category:"Bottoms"}]);
  assert.equal(none.overall,50);
  assert.equal(none.status,"insufficient");
  assert.equal(none.confidence,0);
  assert.equal(none.colourHarmony,null);
  assert.match(none.explanation,/top and bottom/);
});

test("layers stay independent, order is canonical and closure changes visible balance", () => {
  const items = [top("Red"),bottom("Black"),coat("White","open")];
  const original = structuredClone(items);
  const a = rate(items), b = rate([...items.slice(0,2),coat("White","closed")]);
  assert.deepEqual(a, rate([...items].reverse()));
  assert.deepEqual(items,original);
  assert.ok(a.layers[0].visibility>b.layers[0].visibility);
  assert.ok(a.vividShare>b.vividShare);
  assert.ok(Math.abs(b.layers.reduce((n,g)=>n+g.visibility,0)-1)<1e-9);
  assert.equal(rate([dress("Grey")]).paletteCohesion,90);
  assert.equal(rate([dress("Cream","Floral"),coat("Black","open")]).patternCompatibility,92);
  assert.throws(()=>rate([items[0],dress("Red")]),RangeError);
  assert.throws(()=>rate([]),RangeError);
  assert.throws(()=>rate(items,{colourHarmony:-1}),RangeError);
  const contrast=rate(items,{colourHarmony:0,paletteCohesion:0,patternCompatibility:0,accentBalance:0});
  assert.equal(contrast.overall,contrast.contrastBalance);
});

test("effective wardrobe colours take priority across both real wardrobe slots", () => {
  const items=[["Tops","Burgundy"],["Bottoms","Cream"]].map(([category,colour],i)=>
    garmentIntelligence(String(i),{name:colour,category,colour,pattern:"Solid"},
      {palette:[{hex:"#000000",name:"Black",proportion:1}]},{categoryManual:true}));
  const out=evaluateWardrobe(items);
  assert.deepEqual(out.layers.map(g=>g.palette[0].name),["Burgundy","Cream"]);
  assert.equal(out.confidence,100);
});

test("the fixed review set has distinct, reversible selections with bounded, reproducible evidence", () => {
  assert.ok(cases.length >= 150);
  assert.equal(new Set(cases.map(c=>c.id)).size,cases.length);
  assert.equal(new Set(cases.map(c=>JSON.stringify(c.items))).size,cases.length);
  const original = structuredClone(cases);
  for (const {items,id,recipe,rationale,expectation} of cases) {
    assert.ok(Object.hasOwn(expectations,expectation) && rationale,id);
    const result = rate(items);
    assert.deepEqual(result,rate([...items].reverse()),id);
    assert.ok(result.explanation.length>12,id);
    assert.equal(result.layers.filter(g=>!g.palette.length).length,recipe.split("?").length-1,id);
    assert.ok(Math.abs(1-result.layers.reduce((s,g)=>s+g.visibility,0))<1e-8,id);
    for (const k of ["overall","confidence",...Object.keys(result.weights)]) {
      const n=result[k];
      assert.ok(n===null || (Number.isInteger(n) && n>=0 && n<=100),id+" "+k);
    }
    if (expectation==="incomplete") assert.notEqual(result.status,"scored",id);
  }
  assert.deepEqual(cases,original);
});

test("small RGB rounding changes are stable away from classification boundaries", () => {
  const observe = n=>rate([top({rgb:[225+n,213+n,201+n]}),bottom("Navy")]);
  for (const n of [-1,1]) {
    assert.ok(Math.abs(observe(n).overall-observe(0).overall)<=2);
    assert.equal(observe(n).explanation,observe(0).explanation);
  }
});

test("existing Studio selection, replacement and layer retrieval feed scoring without writes", () => {
  const clothes = [["Tops","Cream"],["Bottoms","Olive"],["Outerwear","Black"],["Dresses","Red"]]
    .map(([category,colour],i)=>{
      const id=String(i), data={category,colour,name:colour,pattern:"Solid"};
      return {id,...data,metadata:{},intelligence:garmentIntelligence(id,data,{}, {categoryManual:true})};
    });
  const store=new Map(clothes.map(g=>[g.id,g]));
  const layers=clothes.slice(0,3).reduce((s,g)=>selectGarment(s,g),{});
  const original=structuredClone({layers,clothes});
  const evaluate=slots=>evaluateWardrobe(Object.values(availableLayers(slots,store)).map(id=>store.get(id).intelligence));
  assert.deepEqual(evaluate(layers).layers.map(g=>g.id),["0","1","2"]);
  assert.deepEqual(evaluate(selectGarment(layers,clothes[3])).layers.map(g=>g.id),["3","2"]);
  assert.deepEqual({layers,clothes},original);
});

test("uncertain temperature and corrected duplicate shades do not imply extra evidence", () => {
  const weak=prepareGarment({...top("Orange"),colourConfidence:.2,patternConfidence:.1});
  assert.equal(weak.palette[0].temperature,null);
  assert.ok(weak.missing.includes("low pattern confidence"));
  const item={...top("Black"),confirmed:{primary:"Navy"},palette:[
    {name:"Black",proportion:.7},{name:"Navy",proportion:.3}]};
  const corrected=prepareGarment(item);
  assert.equal(corrected.palette.length,1);
  assert.equal(corrected.palette[0].coverage,1);
  assert.equal(corrected.palette[0].name,"Navy");
  assert.equal(item.palette[0].proportion,.7);
});
