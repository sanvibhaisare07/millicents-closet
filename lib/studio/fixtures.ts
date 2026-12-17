import type { Garment, GarmentCategory } from "./outfits";
import argyle_sweater from "@/assets/millicents-closet-assets/clothing/thumbnails/argyle-sweater.png";
import beige_waistcoat from "@/assets/millicents-closet-assets/clothing/thumbnails/beige-waistcoat.png";
import black_camisole from "@/assets/millicents-closet-assets/clothing/thumbnails/black-camisole.png";
import black_jacket from "@/assets/millicents-closet-assets/clothing/thumbnails/black-jacket.png";
import black_strapless_top from "@/assets/millicents-closet-assets/clothing/thumbnails/black-strapless-top.png";
import black_sweater from "@/assets/millicents-closet-assets/clothing/thumbnails/black-sweater.png";
import black_tee from "@/assets/millicents-closet-assets/clothing/thumbnails/black-tee.png";
import brown_corset from "@/assets/millicents-closet-assets/clothing/thumbnails/brown-corset.png";
import brown_long_sleeve from "@/assets/millicents-closet-assets/clothing/thumbnails/brown-long-sleeve.png";
import burgundy_tee from "@/assets/millicents-closet-assets/clothing/thumbnails/burgundy-tee.png";
import burgundy_wrap_top from "@/assets/millicents-closet-assets/clothing/thumbnails/burgundy-wrap-top.png";
import cream_camisole from "@/assets/millicents-closet-assets/clothing/thumbnails/cream-camisole.png";
import cream_cardigan from "@/assets/millicents-closet-assets/clothing/thumbnails/cream-cardigan.png";
import cream_lace_top from "@/assets/millicents-closet-assets/clothing/thumbnails/cream-lace-top.png";
import cream_puff_sleeve from "@/assets/millicents-closet-assets/clothing/thumbnails/cream-puff-sleeve.png";
import navy_sweater from "@/assets/millicents-closet-assets/clothing/thumbnails/navy-sweater.png";
import striped_tee from "@/assets/millicents-closet-assets/clothing/thumbnails/striped-tee.png";
import white_lace_top from "@/assets/millicents-closet-assets/clothing/thumbnails/white-lace-top.png";
import white_off_shoulder from "@/assets/millicents-closet-assets/clothing/thumbnails/white-off-shoulder.png";
import white_shirt from "@/assets/millicents-closet-assets/clothing/thumbnails/white-shirt.png";

const samples: [string, string, GarmentCategory, string][] = [
  ["black-camisole", "Black Camisole", "Tops", black_camisole.src],
  ["cream-camisole", "Cream Camisole", "Tops", cream_camisole.src],
  ["burgundy-wrap-top", "Burgundy Wrap Top", "Tops", burgundy_wrap_top.src],
  ["striped-tee", "Striped Tee", "Tops", striped_tee.src],
  ["cream-lace-top", "Cream Lace Top", "Tops", cream_lace_top.src],
  ["black-tee", "Black Tee", "Tops", black_tee.src],
  ["white-lace-top", "White Lace Top", "Tops", white_lace_top.src],
  ["brown-corset", "Brown Corset", "Tops", brown_corset.src],
  ["argyle-sweater", "Argyle Sweater", "Tops", argyle_sweater.src],
  ["black-jacket", "Black Jacket", "Outerwear", black_jacket.src],
  ["cream-cardigan", "Cream Cardigan", "Outerwear", cream_cardigan.src],
  ["black-sweater", "Black Sweater", "Tops", black_sweater.src],
  ["white-shirt", "White Shirt", "Tops", white_shirt.src],
  ["burgundy-tee", "Burgundy Tee", "Tops", burgundy_tee.src],
  ["beige-waistcoat", "Beige Waistcoat", "Tops", beige_waistcoat.src],
  ["black-strapless-top", "Black Strapless Top", "Tops", black_strapless_top.src],
  ["navy-sweater", "Navy Sweater", "Tops", navy_sweater.src],
  ["cream-puff-sleeve", "Cream Puff Sleeve", "Tops", cream_puff_sleeve.src],
  ["brown-long-sleeve", "Brown Long Sleeve", "Tops", brown_long_sleeve.src],
  ["white-off-shoulder", "White Off Shoulder", "Tops", white_off_shoulder.src],
  ["black-wide-leg-jeans", "Black Wide-Leg Jeans", "Bottoms", "/game-assets/black-wide-leg-jeans.png"],
];

export const studioFixtures: Garment[] = samples.map(([id, name, category, thumbnail]) => ({
  id: "fixture-" + id,
  name,
  category,
  metadata: { thumbnail },
}));

export const studioGarments = new Map(studioFixtures.map((garment) => [garment.id, garment]));
