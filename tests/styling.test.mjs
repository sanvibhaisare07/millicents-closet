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
