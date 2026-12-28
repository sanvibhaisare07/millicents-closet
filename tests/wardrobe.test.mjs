import { fittingProfile, fittingSubtype } from "../lib/fitting/contract.ts";
import { garmentIntelligence } from "../lib/studio/garment-intelligence.ts";
import { parseVisionResult } from "../lib/wardrobe-server/vision-result.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import sharp from "sharp";
import { maxImageBytes, parseGarmentInput, WardrobeError } from "../lib/studio/wardrobe-contract.ts";
import { validateImage } from "../lib/wardrobe-server/images.ts";
import { verifyMutationOrigin } from "../lib/wardrobe-server/http.ts";

const sample = { name: "Ivory shirt", category: "Tops" };
const image = () => sharp({ create: { width: 24, height: 24, channels: 4, background: "#ffff0080" } });
const photo = (bytes, name = "shirt.png", type = "image/png") => new File([bytes], name, { type });

test("mutations use the browser Host when the framework rewrites its absolute URL", () => {
  const url = "http://localhost:3134/api/garments";
  const host = "127.0.0.1:3134";
  assert.doesNotThrow(() => verifyMutationOrigin(new Request(url, { headers: { host, origin: "http://" + host } })));
  assert.throws(() => verifyMutationOrigin(new Request(url, { headers: { host, origin: "http://another-site.test" } })),
    { status: 403 });
});

test("metadata validates categories, cleans tags, clears optional values, and rejects internal fields", () => {
  const initial = parseGarmentInput({ ...sample, fabric: " cotton ", styleTags: [" casual ", "casual"] });
  assert.deepEqual(initial, { ...sample, fabric: "cotton", styleTags: ["casual"] });
  assert.deepEqual(parseGarmentInput({ fabric: null, styleTags: [] }, initial), sample);
  assert.throws(() => parseGarmentInput({ ...sample, category: "Shoes" }), WardrobeError);
  assert.throws(() => parseGarmentInput({ ...sample, processingStatus: "completed" }), WardrobeError);
  assert.throws(() => parseGarmentInput({ ...sample, name: "" }), WardrobeError);
});

test("decoded formats and bytes are verified independently of filename and MIME", async () => {
  for (const format of ["jpeg", "png", "webp"]) {
    const bytes = await image().toFormat(format).toBuffer();
    const result = await validateImage(photo(bytes, "fake.jpg", "text/plain"));
    assert.equal(result.format, format);
    assert.equal(result.width, 24);
    assert.deepEqual(result.bytes, bytes);
  }
  const bytes = await image().png().toBuffer();
  const corrupted = Buffer.from(bytes);
  corrupted[Math.floor(corrupted.length / 2)] ^= 255;
  await assert.rejects(validateImage(photo(corrupted)), WardrobeError);
  await assert.rejects(validateImage(photo(bytes.subarray(0, -12))), WardrobeError);
  await assert.rejects(validateImage(photo(Buffer.from("Not a photo"))), { status: 415 });
  await assert.rejects(validateImage(photo(Buffer.alloc(0))), { status: 400 });
  await assert.rejects(validateImage(photo(Buffer.alloc(maxImageBytes + 1))), { status: 413 });
  const wide = await sharp({ create: { width: 8193, height: 1, channels: 3, background: "white" } }).png().toBuffer();
  await assert.rejects(validateImage(photo(wide)), { status: 413 });
});

test("SQLite persists wardrobe data and handles cleanup after create or delete failures", async () => {
  const root = await mkdtemp(join(tmpdir(), "millicent-test-"));
  try {
    const bootstrap = new DatabaseSync(join(root, "wardrobe.sqlite"));
    const migrations = (await readdir("prisma/migrations", { withFileTypes: true }))
      .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
    for (const directory of migrations) {
      bootstrap.exec(await readFile(join("prisma/migrations", directory, "migration.sql"), "utf8"));
    }
    bootstrap.close();

    // The child owns SQLite's native handles, so Windows can delete the database after it exits.
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "tests/wardrobe-scenario.mjs"], {
      env: { ...process.env, MILLICENT_DATA_DIR: root },
      encoding: "utf8",
      timeout: 20_000,
    });
    assert.equal(run.status, 0, run.stderr || run.error?.message);
  } finally {
    if (dirname(resolve(root)) === resolve(tmpdir())) {
      await rm(root, { recursive: true, force: true, maxRetries: 5 });
    }
  }
});

test("intelligence preserves provenance, unknowns and category applicability", () => {
  const input = { name: "Pants", category: "Bottoms", colour: "Tan", waistRise: "Mid" };
  const analysis = { prediction: { category: "Bottoms", subcategory: null, scores: [
    {label:"Bottoms", similarity:.31},{label:"Tops",similarity:.28}],reviewReason:null },
    attributes: { neckline: {kind:"observable",value:"V"}, season: {kind:"inferred",value:"Cool",similarity:.3} },
    palette: [{name:"Brown",hex:"#523333",proportion:1}] };
  const value = garmentIntelligence("a", input, analysis, {});
  assert.equal(value.category.confidence.value, .03);
  assert.equal(value.subtype, null);
  assert.equal(value.appearance.neckline, null);
  assert.equal(value.appearance.straps, null);
  assert.equal(value.appearance.primaryColour.source, "user");
  assert.equal(value.corrections.colour, "Tan");
  assert.equal(value.appearance.waistRise.value, "Mid");
  assert.deepEqual(value.styling.seasons.value, ["Cool"]);
  assert.equal(value.analysisVersion, null);
  assert.equal(garmentIntelligence("a",input,{},{}).category.source, "imported");
});

test("open and closed layers have different possible roles and styling stays inferred", () => {
  const result = { name:"Cardigan", prediction:{ category:"Outerwear",subcategory:"Cardigan",
    scores:[],reviewReason:null }, palette:[], attributes:{
      construction:{kind:"observable",value:"Open Front",source:"geometry"},
      warmth:{kind:"inferred",value:"Warm",similarity:.27} },
    models:{segmentation:"a",classification:"b",attributePolicy:"c",colour:"d"} };
  result.palette = [{ name: "White", hex: "#FFFFFF", lab: [100, 0, 0], proportion: 1 }];
  const a = parseVisionResult(result);
  assert.deepEqual(a.palette[0].lab, [100, 0, 0]);
  assert.throws(() => parseVisionResult({ ...result, palette: [{...result.palette[0], lab:[101,0,0]}] }), WardrobeError);
  const row = { name:"Cardigan", category:"Outerwear", subcategory:"Cardigan" };
  const view = garmentIntelligence("id",row,a,{});
  assert.deepEqual(view.styling.roles.value, ["mid","outer"]);
  assert.equal(view.appearance.construction.source, "geometry");
  assert.equal(view.appearance.construction.confidence, null);
  assert.ok(garmentIntelligence("id",{ ...row,subcategory:"Waistcoat" },{},{}).styling.roles.value.includes("base"));
  result.attributes.warmth.kind = "observable";
  assert.throws(() => parseVisionResult(result), WardrobeError);
});

test("category corrections exclude stale attributes and retain independent evidence", () => {
  const analysis = {
    prediction: { category: "Tops", subcategory: "Blouse", scores: [], reviewReason: null },
    palette: [{ name: "Sage", hex: "#9BA68D", proportion: 1 }],
    attributes: {
      construction: { kind: "observable", value: "Open front" },
      sleeveType: { kind: "observable", value: "Puff Sleeve" },
      strapType: { kind: "observable", value: "Wide Shoulder Straps" },
      style: { kind: "inferred", value: "Romantic" },
    },
  };
  const original = garmentIntelligence("a", { name: "Top", category: "Tops" }, analysis, {});
  assert.equal(original.appearance.straps, null);
  const corrected = garmentIntelligence("a", {
    name: "Skirt", category: "Bottoms", subcategory: "Midi Skirt", pattern: "Striped",
  }, analysis, { categoryManual: true });
  assert.equal(corrected.category.source, "user");
  assert.equal(corrected.appearance.primaryColour.value, "Sage");
  assert.equal(corrected.appearance.pattern.source, "user");
  assert.equal(corrected.appearance.construction, null);
  assert.equal(corrected.styling.styleTags, null);
});

test("worn product evidence names a garment without sampling wearer pixels", () => {
  const row = { name: "Shirt", category: "Tops", subcategory: "Shirt" };
  const prediction = { category: "Tops", subcategory: "Shirt", reviewReason: null,
    containsWearer: true, categorySource: "combined", subtypeSource: "combined", scores: [],
    product: {category:"Tops", subcategory:"Shirt", categoryGap:.04, subtypeGap:.02} };
  const worker = { prediction, name:"Shirt", attributes:{}, palette:[],
    models:{segmentation:"a",classification:"b",product:"encoder",attributePolicy:"c",colour:"d"} };
  const parsed = parseVisionResult(worker);
  assert.equal(parsed.models.product, "encoder");
  parsed.palette.push({ name:"Tan", hex:"#B68F6B", proportion:1 });
  const view = garmentIntelligence("id",row,parsed,{});
  assert.equal(view.category.source,"combined");
  assert.equal(view.subtype.confidence.value,.02);
  assert.equal(view.appearance.primaryColour,null);
  assert.equal(view.recognition.containsWearer,true);
  prediction.product.categoryGap = -1;
  assert.throws(() => parseVisionResult(worker), WardrobeError);
});

test("a product length cannot change dress drape without confirmation", () => {
  const p = {product:{subcategory:"Maxi Dress"}, subtypeSource:"combined"};
  const automatic = fittingSubtype("Dresses", "Maxi Dress", false, p);
  assert.equal(fittingProfile("Dresses", automatic), "dress");
  assert.equal(fittingSubtype("Dresses", "Maxi Dress", true, p), "Maxi Dress");
  assert.equal(fittingSubtype("Dresses", "Mini Dress", false, null), "Mini Dress");
  assert.equal(fittingSubtype("Dresses", "Jumpsuit", false, p), "Jumpsuit");
});

test("optional product features support the intelligence view without altering fit hints", () => {
  const row = { name:"Coat", category:"Outerwear", subcategory:"Coat", fit:"Tailored" };
  const features = { fit:{value:"Relaxed Fit",margin:.03}, silhouette:{value:"A-Line Silhouette",margin:.02} };
  const prediction = { category:"Outerwear", subcategory:"Coat", reviewReason:null, scores:[],
    product:{category:"Outerwear",subcategory:"Coat",categoryGap:.03,subtypeGap:.02,features} };
  const worker = { prediction, name:"Coat", attributes:{}, palette:[],
    models:{segmentation:"a",classification:"b",attributePolicy:"c",colour:"d"} };
  const parsed = parseVisionResult(worker);
  const view = garmentIntelligence("id",row,parsed,{});
  assert.equal(view.appearance.fit.value,"Tailored");
  assert.equal(view.appearance.silhouette.confidence.metric,"margin");
  assert.equal(parsed.attributes.silhouette,undefined);
  features.fit.margin = -1;
  assert.throws(() => parseVisionResult(worker), WardrobeError);
});
