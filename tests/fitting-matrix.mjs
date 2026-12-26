// Offline contract regression for cv_service.fitting.evaluate or inspector results.
// Input contains private garment metadata. Print aggregate counts only.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { outerAllowance, removeGarment, waistOverlap } from "../lib/studio/outfits.ts";
import { underlayerClip } from "../lib/fitting/contract.ts";

const dir = process.argv[2];
assert.ok(dir, "Provide a directory of fitting JSON files or evaluator results.");
const files = readdirSync(dir).filter(file => file.endsWith(".json"));
const rows = (files.includes("results.json") ? ["results.json"] : files)
  .flatMap(file => JSON.parse(readFileSync(join(dir, file), "utf8")));
const fits = rows.map(row => row.fit?.validation ? row.fit : row.result ?? row)
  .filter(fit => fit.validation?.processed);
const tops = fits.filter(fit => fit.composition?.torsoSpan);
const bottoms = fits.filter(fit => fit.composition?.waistEdge);
const coats = fits.filter(fit => fit.structure.category === "Outerwear");
const dresses = fits.filter(fit => fit.structure.category === "Dresses");
assert.ok(tops.length && bottoms.length, "Need independent tops and bottoms.");
assert.equal(new Set(fits.map(fit => fit.avatarVersion)).size, 1);
const snapshot = JSON.stringify(fits);
let decisions = 0, coatPairs = 0;
for (const bottom of bottoms) {
  const edge = bottom.composition.waistEdge;
  assert.ok(edge.length > 2 && edge.every(([x], i) => !i || x > edge[i-1][0]));
  for (const top of tops) {
    const uncovered = top.structure.targetHemY < bottom.structure.targetWaistY-12;
    for (const mode of ["auto", "untucked", "front", "tucked"]) {
      const decision = waistOverlap(top, bottom, mode);
      if (mode === "untucked" || uncovered) assert.equal(decision.waistbandInFront, false);
      if (decision.waistbandInFront) assert.ok(decision.mask, "Unmasked tuck would cover sleeves");
      for (const polygon of [decision.cut, decision.bottomClip]) {
        if (polygon) assert.ok(polygon.length >= 3 && polygon.flat().every(n => Number.isFinite(n) && n >= 0 && n <= 1));
      }
      decisions++;
    }
    assert.deepEqual(waistOverlap(top, bottom), waistOverlap(top, bottom, "auto"));
  }
}
for (const coat of coats) {
  if (coat.underlayerOutline) assert.ok(underlayerClip(coat));
  for (const inner of [...tops, ...dresses]) {
    const layers = inner.structure.category === "Dresses" ? { Dresses: "dress" } : { Tops: "top", Bottoms: "bottom" };
    assert.ok(outerAllowance(inner, coat) >= 1);
    assert.deepEqual(removeGarment({ ...layers, Outerwear: "coat" }, "Outerwear"), layers);
    assert.equal(outerAllowance(inner, undefined), 1);
    coatPairs++;
  }
}
assert.equal(JSON.stringify(fits), snapshot);
console.log({ processed: fits.length, tops: tops.length, bottoms: bottoms.length, decisions, coatPairs });
