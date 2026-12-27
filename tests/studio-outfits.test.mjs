import assert from "node:assert/strict";
import test from "node:test";
import { adjustmentKey, fitContext, layerTransform, readAdjustment } from "../lib/studio/adjustments.ts";
import { fittingProfile } from "../lib/fitting/contract.ts";
import { positionedFit, outerAllowance, availableLayers, filterGarments, removeGarment, selectGarment, waistOverlap } from "../lib/studio/outfits.ts";

const garment = (id, category) => ({ id, category, name: id, metadata: {} });

test("separates replace and remove independently without modifying a saved selection", () => {
  const original = Object.freeze({ Tops: "tank", Bottoms: "jeans" });
  assert.deepEqual(selectGarment(original, garment("tee", "Tops")), { Tops: "tee", Bottoms: "jeans" });
  assert.deepEqual(selectGarment(original, garment("skirt", "Bottoms")), { Tops: "tank", Bottoms: "skirt" });
  assert.deepEqual(removeGarment(original, "Tops"), { Bottoms: "jeans" });
  assert.deepEqual(removeGarment(original, "Bottoms"), { Tops: "tank" });
});

test("waist overlap follows both fitted layers and never alters either asset", () => {
  const crop = { structure: { targetRange: "waist-length", targetHemY: 646 } };
  const long = { structure: { targetRange: "longline", targetHemY: 950 } };
  const high = { structure: { waistRise: "high", targetWaistY: 630 } };
  const low = { structure: { waistRise: "low", targetWaistY: 735 } };
  assert.equal(waistOverlap(crop, low).waistbandInFront, false);
  assert.equal(waistOverlap(crop, high).waistbandInFront, true);
  assert.equal(waistOverlap(long, high).waistbandInFront, false);
  assert.equal(waistOverlap(long, high, "tucked").waistbandInFront, true);
  const torso = { ...long, composition: { torsoSpan: [.30, .69] } };
  const band = { ...high, composition: { waistEdge: [[.36, .31], [.48, .32], [.61, .31]] } };
  const tucked = waistOverlap(torso, band, "tucked");
  assert.match(decodeURIComponent(tucked.mask), /3000,3100 3600,3100 4800,3200 6100,3100 6900,3100/);
  const dropped = { ...torso, targetLandmarks: {
    armpit: [[.31, .33], [.67, .33]], hem: [[.3, .37], [.69, .37]],
  } };
  const mask = decodeURIComponent(waistOverlap(dropped, band, "tucked").mask);
  assert.match(mask, /3000,3700 3100,3300 3600,3100/);
  assert.match(mask, /6100,3100 6700,3300 6900,3700/);
  assert.equal(waistOverlap(torso, band).mask, undefined);
  assert.equal(waistOverlap(torso, { ...band, composition: { waistEdge: [[-1, .3]] } }, "tucked").mask, undefined);
  assert.equal(waistOverlap(crop, high, "untucked").waistbandInFront, false);
  assert.equal(waistOverlap(long, undefined, "tucked").waistbandInFront, false);
  assert.equal(waistOverlap(crop, low, "tucked").waistbandInFront, false);
  const loose = { ...torso, targetLandmarks: {
    armpit: [[.31, .28], [.67, .28]], hem: [[.30, .37], [.69, .37]],
  } };
  const looseMask = decodeURIComponent(waistOverlap(loose, band, "tucked").mask);
  assert.match(looseMask, /3000,2860 .*3600,3100 4800,3200 6100,3100 .*6900,2860/);
  const pullover = { ...torso, composition: { ...torso.composition, sleeveBoundary: [
    [[.33, .24], [.67, .24]], [[.34, .30], [.66, .30]], [[.31, .40], [.69, .40]],
  ] } };
  const cuffSafe = decodeURIComponent(waistOverlap(pullover, band, "tucked").mask);
  assert.match(cuffSafe, /3100,4000 3370,3100 3600,3100/);
  assert.match(cuffSafe, /6100,3100 6630,3100 6900,4000/);
  assert.equal(long.structure.targetHemY, 950);
});

test("a dress replaces both separates and preserves outerwear", () => {
  const layers = { Tops: "shirt", Bottoms: "jeans", Outerwear: "coat" };
  assert.deepEqual(selectGarment(layers, garment("dress", "Dresses")), {
    Dresses: "dress", Outerwear: "coat",
  });
});

test("either separate replaces a dress and leaves outerwear independent", () => {
  for (const category of ["Tops", "Bottoms"]) {
    const layers = selectGarment({ Dresses: "dress", Outerwear: "coat" }, garment("piece", category));
    assert.deepEqual(layers, { [category]: "piece", Outerwear: "coat" });
    assert.deepEqual(removeGarment(layers, "Outerwear"), { [category]: "piece" });
  }
  assert.deepEqual(selectGarment({ Dresses: "dress" }, garment("coat", "Outerwear")), {
    Dresses: "dress", Outerwear: "coat",
  });
});

test("bottom families distinguish leg shapes, skirts and shorts", () => {
  assert.equal(fittingProfile("Bottoms", "Wide_leg jeans"), "wide");
  assert.equal(fittingProfile("Bottoms", "High-rise Wide-leg Jeans"), "wide");
  assert.equal(fittingProfile("Bottoms", "Low-waisted Bootcut Jeans"), "flare");
  assert.equal(fittingProfile("Bottoms", "Mid-rise Leggings"), "pants");
  assert.equal(fittingProfile("Bottoms", "Flared Jeans"), "flare");
  assert.equal(fittingProfile("Bottoms", "Bermuda Shorts"), "shorts");
  assert.equal(fittingProfile("Bottoms", "Pleated Skirt"), "flared-skirt");
  assert.equal(fittingProfile("Bottoms", "Camisole"), undefined);
});

test("category and case-insensitive trimmed search combine", () => {
  const top = garment("Cream top", "Tops");
  const coat = garment("Cream coat", "Outerwear");
  assert.deepEqual(filterGarments([top, coat], "Outerwear", "  CREAM "), [coat]);
  assert.deepEqual(filterGarments([top, coat], "All", "absent"), []);
});

test("upper-body fitting uses a shared sleeve profile and requires structure for a generic top", () => {
  for (const subtype of ["Fitted T-shirt", "loose Tshirt", "Oversized T‑Shirt", "Cropped T-shirt", "raglan_t_shirt",
    "Long-Sleeved Top", "Sweatshirt", "Button-Up Shirt", "Puff-Sleeved Blouse"]) {
    assert.equal(fittingProfile("Tops", subtype), "tee");
  }
  assert.equal(fittingProfile("Tops", "Corset"), "strapless");
  assert.equal(fittingProfile("Tops", "Sweater", { neckline: "Off the Shoulder" }), "off-shoulder");
  assert.equal(fittingProfile("Tops", null, { sleeveLength: "Long Sleeves" }), "tee");
  assert.equal(fittingProfile("Tops", null, { strapType: "Spaghetti Straps" }), "camisole");
  assert.equal(fittingProfile("Tops", null), "auto");
  assert.equal(fittingProfile("Tops", "Sleeveless Top"), "auto");
  assert.equal(fittingProfile("Outerwear", "Jacket", { sleeveLength: "Long Sleeves" }), "outer");
  assert.equal(fittingProfile("Outerwear", "Open Cardigan"), "open");
  assert.equal(fittingProfile("Dresses", "Wrap Dress"), "dress");
  assert.equal(fittingProfile("Tops", "One-Shoulder Top"), "asymmetric");
  assert.equal(fittingProfile("Tops", "Sleeveless Top", { neckline: "Halter Neck" }), "asymmetric");
  assert.equal(fittingProfile("Tops", "Racerback Top"), "tank");
  assert.equal(fittingProfile("Tops", "Bell-Sleeve Blouse"), "tee");
  assert.equal(fittingProfile("Tops", "Structured Crop Top"), "strapless");
  assert.equal(fittingProfile("Tops", "Jacket", { sleeveLength: "Long Sleeves" }), undefined);
});
test("dungarees retain an independent inner top in either order and on restore", () => {
  const overalls = { ...garment("bib", "Dresses"), metadata: { subcategory: "Dungarees" } };
  const top = garment("shirt", "Tops");
  const expected = { Dresses: "bib", Tops: "shirt" };
  assert.equal(fittingProfile("Dresses", "Dungarees"), "jumpsuit");
  assert.deepEqual(selectGarment({ Tops: "shirt", Bottoms: "jeans" }, overalls), expected);
  assert.deepEqual(selectGarment({ Dresses: "bib" }, top, overalls), expected);
  assert.deepEqual(availableLayers(expected, new Map([["shirt", top], ["bib", overalls]])), expected);
});
test("outerwear allowance follows the inner garment and clears on removal", () => {
  const coat = { structure: { category: "Outerwear", family: "coat" } };
  const shirt = { structure: { fit: "fitted" } };
  const sweater = { structure: { subcategory: "Sweater" } };
  assert.equal(outerAllowance(undefined, coat), 1);
  assert.equal(outerAllowance(sweater, undefined), 1);
  assert.ok(outerAllowance(sweater, coat) > outerAllowance(shirt, coat));
});
test("fit memory isolates outfit, wearing mode, version, source revision and avatar", () => {
  const row = { id: "top", result: { status: "ready", profile: "tee", revision: "r1",
    result: { avatarVersion: "current", algorithmVersion: "current" } } };
  const context = fitContext([row]);
  assert.ok(context);
  assert.equal(fitContext([{ id: "loading" }]), undefined);
  assert.notEqual(context, fitContext([row, { ...row, id: "pants" }]));
  assert.notEqual(context, fitContext([{ ...row, result: { ...row.result, revision: "r2" } }]));
  for (const field of ["avatarVersion", "algorithmVersion"]) {
    const result = { ...row.result, result: { ...row.result.result, [field]: "old" } };
    assert.notEqual(context, fitContext([{ ...row, result }]));
  }
  assert.notEqual(adjustmentKey(context, "top", "auto"), adjustmentKey(context, "top", "tucked"));
  assert.equal(layerTransform(readAdjustment('{"rotation":100,"vertical":null}')), undefined);
  assert.equal(layerTransform(readAdjustment('{"rotation":2,"length":105}')), "rotate(2deg) scale(1, 1.05)");
});

test("waist cuts use measured coverage and follow adjustments without altering source layers", () => {
  const bottom = { structure: { targetWaistY: 630 }, composition: {
    waistEdge: Array.from({length:25}, (_,i) => [.36+i*.01,.313]) } };
  const top = { structure: { targetHemY: 728 }, composition: { torsoSpan: [.31,.66],
    waistCoverage: Array.from({length:22}, (_,i) => [.305+i*.002,.35,.62]) } };
  const before = JSON.stringify([top,bottom]);
  const auto = waistOverlap(top,bottom);
  assert.ok(auto.bottomClip);
  assert.equal(auto.mask, undefined);
  const front = waistOverlap(top,bottom,"front");
  assert.ok(front.mask && front.bottomClip);
  assert.ok(front.cut.every(([x]) => x > .35 && x < .61));
  assert.equal(waistOverlap(top,bottom,"tucked").bottomClip, undefined);
  const raised = positionedFit({fitting:bottom,adjustment:readAdjustment('{"rise":16}')},true);
  assert.equal(Math.round(raised.structure.targetWaistY),614);
  const moved = positionedFit({fitting:bottom,adjustment:readAdjustment('{"vertical":24}')},true);
  assert.equal(moved.structure.targetWaistY,654);
  assert.notDeepEqual(waistOverlap(top,moved,"front").cut,front.cut);
  assert.equal(JSON.stringify([top,bottom]),before);
});

test("a pointed tip never limits the width of a full tuck or cuts away the pockets", () => {
  const bottom = { structure: { targetWaistY: 630 }, composition: {
    waistEdge: Array.from({ length: 25 }, (_,i) => [.36+i*.01,.313]) } };
  const corset = { structure: { family: "structured corset", targetHemY: 728 }, composition: {
    torsoSpan: [.43,.54], waistCoverage: Array.from({ length: 22 }, (_,i) => [.305+i*.002,.35,.62]) } };
  const tucked = waistOverlap(corset, bottom, "tucked");
  assert.deepEqual(tucked.cut.slice(1, -3), bottom.composition.waistEdge);
  assert.equal(waistOverlap(corset, bottom, "auto").mask, undefined);
  const front = waistOverlap(corset, bottom, "front");
  assert.ok(front.mask);
  assert.equal(front.bottomClip, undefined);
});
