import assert from "node:assert/strict";
import test from "node:test";
import { applyRecommendedOutfit } from "../lib/avatar-outfit.ts";
import { recommendOutfits, replaceOutfitItem } from "../lib/recommendations.ts";

function garment(id, category, overrides = {}) {
  const colour = overrides.mainColour ?? "Black";
  return {
    id,
    name: id,
    category,
    subcategory: category === "Bottoms" ? "Trousers" : "Top",
    mainColour: colour,
    colours: [{ name: colour, hex: overrides.hex ?? "#171719", proportion: 1, family: overrides.family ?? "neutral" }],
    pattern: "Solid",
    style: "Casual",
    material: null,
    fit: category === "Tops" ? "Fitted" : "Relaxed",
    silhouette: category === "Bottoms" ? "Wide-leg" : "Fitted",
    seasons: ["spring", "summer", "autumn"],
    occasions: ["casual", "college"],
    formalityLevel: 2,
    listingAsset: `/wardrobe/${id}.png`,
    avatarAsset: `/avatar/${id}.png`,
    available: true,
    metadataSource: "user-entered",
    ...overrides,
  };
}

const request = (overrides = {}) => ({ occasion: "casual", limit: 5, ...overrides });

test("generates complete outfits from tops, bottoms, and optional shoes", () => {
  const wardrobe = [
    garment("top-a", "Tops"), garment("top-b", "Tops", { mainColour: "Blue", hex: "#254b97", family: "cool" }),
    garment("pants-a", "Bottoms"), garment("pants-b", "Bottoms", { mainColour: "Gray", hex: "#777777" }),
    garment("shoes", "Shoes"),
  ];
  const result = recommendOutfits(wardrobe, request());
  assert.equal(result.status, "ready");
  assert.equal(result.recommendations.length, 4);
  for (const look of result.recommendations) {
    assert.ok(look.items.some((item) => item.category === "Tops"));
    assert.ok(look.items.some((item) => item.category === "Bottoms"));
    assert.equal(typeof look.score, "number");
  }
});

test("ranks a harmonious palette above a clashing palette", () => {
  const wardrobe = [
    garment("top-blue", "Tops", { mainColour: "Blue", hex: "#2255bb", family: "cool" }),
    garment("top-orange", "Tops", { mainColour: "Violet", hex: "#a722dd", family: "cool" }),
    garment("pants-blue", "Bottoms", { mainColour: "Blue", hex: "#244fb2", family: "cool" }),
  ];
  const result = recommendOutfits(wardrobe, request());
  assert.equal(result.recommendations[0].items.find((item) => item.category === "Tops")?.id, "top-blue");
  assert.ok(result.recommendations[0].breakdown.colourHarmony > result.recommendations[1].breakdown.colourHarmony);
});

test("ranks formal pieces above casual pieces for a formal occasion", () => {
  const wardrobe = [
    garment("formal-top", "Tops", { style: "Formal", occasions: ["formal"], formalityLevel: 5 }),
    garment("casual-top", "Tops", { style: "Casual", occasions: ["casual"], formalityLevel: 1 }),
    garment("trousers", "Bottoms", { style: "Formal", occasions: ["formal"], formalityLevel: 4 }),
  ];
  const result = recommendOutfits(wardrobe, request({ occasion: "formal" }));
  assert.equal(result.recommendations[0].items.find((item) => item.category === "Tops")?.id, "formal-top");
});

test("hard-excludes skirts from generation when the user requests no skirts", () => {
  const wardrobe = [
    garment("top", "Tops"),
    garment("skirt", "Bottoms", { subcategory: "Skirt", silhouette: "A-line" }),
    garment("pants", "Bottoms"),
  ];
  const result = recommendOutfits(wardrobe, request({ restrictions: { noSkirts: true } }));
  assert.ok(result.recommendations.length > 0);
  assert.ok(result.recommendations.every((look) => look.items.every((item) => item.id !== "skirt")));
});

test("replaces one item and preserves the selected top, shoes, and bag", () => {
  const wardrobe = [
    garment("top", "Tops"), garment("old-skirt", "Bottoms", { subcategory: "Skirt" }), garment("pants", "Bottoms"),
    garment("shoes", "Shoes"), garment("bag", "Bags"),
  ];
  const result = replaceOutfitItem(wardrobe, { Tops: "top", Bottoms: "old-skirt", Shoes: "shoes", Bags: "bag" }, "Bottoms", request({ restrictions: { noSkirts: true } }));
  assert.equal(result.status, "replaced");
  const look = result.alternatives[0];
  assert.deepEqual(new Set(look.itemIds), new Set(["top", "pants", "shoes", "bag"]));
  assert.ok(look.items.every((item) => item.subcategory !== "Skirt"));
});

test("reports insufficient wardrobe instead of making up a look", () => {
  const result = recommendOutfits([garment("only-top", "Tops")], request());
  assert.equal(result.status, "insufficient-wardrobe");
  assert.equal(result.recommendations.length, 0);
  assert.match(result.message, /top and bottom|dress/i);
});

test("applying a recommendation preserves avatar customization", () => {
  const avatar = {
    id: "millicent",
    customizations: { skinTone: "warm", bodyShape: "petite", hairstyle: "long", hairColour: "espresso", face: "smile-2" },
    layers: { Shoes: "old-shoes" },
  };
  const wardrobe = [garment("top", "Tops"), garment("pants", "Bottoms")];
  const recommendation = recommendOutfits(wardrobe, request()).recommendations[0];
  const applied = applyRecommendedOutfit(avatar, recommendation.itemIds, wardrobe);
  assert.deepEqual(applied.avatar.customizations, avatar.customizations);
  assert.equal(applied.avatar.id, avatar.id);
  assert.deepEqual(applied.avatar.layers, { Tops: "top", Bottoms: "pants" });
});

test("returns only distinct core outfits", () => {
  const wardrobe = [
    garment("top-a", "Tops"), garment("top-b", "Tops"), garment("pants-a", "Bottoms"), garment("pants-b", "Bottoms"),
    garment("shoe-a", "Shoes"), garment("shoe-b", "Shoes"),
  ];
  const result = recommendOutfits(wardrobe, request({ limit: 10 }));
  const signatures = result.recommendations.map((look) => look.coreSignature);
  assert.equal(new Set(signatures).size, signatures.length);
  assert.equal(new Set(result.recommendations.map((look) => look.id)).size, result.recommendations.length);
  assert.equal(result.recommendations.length, 4);
});

test("does not recommend an uploaded item without a compatible avatar layer", () => {
  const unaligned = garment("upload", "Tops", { avatarAsset: null });
  const result = recommendOutfits([unaligned, garment("pants", "Bottoms")], request());
  assert.equal(result.status, "insufficient-wardrobe");
  assert.deepEqual(result.excludedForMissingAvatarAsset, ["upload"]);
});
