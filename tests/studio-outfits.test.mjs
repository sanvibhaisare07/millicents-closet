import assert from "node:assert/strict";
import test from "node:test";
import { fittingProfile } from "../lib/fitting/contract.ts";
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
  assert.equal(fittingProfile("Tops", "Jacket", { sleeveLength: "Long Sleeves" }), undefined);
});
