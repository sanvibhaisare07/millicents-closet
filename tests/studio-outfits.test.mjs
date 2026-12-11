import assert from "node:assert/strict";
import test from "node:test";
import { filterGarments, removeGarment, selectGarment } from "../lib/studio/outfits.ts";

const garment = (id, category) => ({ id, category, name: id, metadata: {} });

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

test("category and case-insensitive trimmed search combine", () => {
  const top = garment("Cream top", "Tops");
  const coat = garment("Cream coat", "Outerwear");
  assert.deepEqual(filterGarments([top, coat], "Outerwear", "  CREAM "), [coat]);
  assert.deepEqual(filterGarments([top, coat], "All", "absent"), []);
});
