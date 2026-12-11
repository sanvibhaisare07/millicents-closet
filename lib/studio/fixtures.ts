import type { Garment, GarmentCategory } from "./outfits";
import argyle_sweater from "@/assets/millicents-closet-assets/clothing/cutouts/argyle-sweater.png";
import beige_waistcoat from "@/assets/millicents-closet-assets/clothing/cutouts/beige-waistcoat.png";
import black_camisole from "@/assets/millicents-closet-assets/clothing/cutouts/black-camisole.png";
import black_jacket from "@/assets/millicents-closet-assets/clothing/cutouts/black-jacket.png";
import black_strapless_top from "@/assets/millicents-closet-assets/clothing/cutouts/black-strapless-top.png";
import black_sweater from "@/assets/millicents-closet-assets/clothing/cutouts/black-sweater.png";
import black_tee from "@/assets/millicents-closet-assets/clothing/cutouts/black-tee.png";
import brown_corset from "@/assets/millicents-closet-assets/clothing/cutouts/brown-corset.png";
import brown_long_sleeve from "@/assets/millicents-closet-assets/clothing/cutouts/brown-long-sleeve.png";
import burgundy_tee from "@/assets/millicents-closet-assets/clothing/cutouts/burgundy-tee.png";
import burgundy_wrap_top from "@/assets/millicents-closet-assets/clothing/cutouts/burgundy-wrap-top.png";
import cream_camisole from "@/assets/millicents-closet-assets/clothing/cutouts/cream-camisole.png";
import cream_cardigan from "@/assets/millicents-closet-assets/clothing/cutouts/cream-cardigan.png";
import cream_lace_top from "@/assets/millicents-closet-assets/clothing/cutouts/cream-lace-top.png";
import cream_puff_sleeve from "@/assets/millicents-closet-assets/clothing/cutouts/cream-puff-sleeve.png";
import navy_sweater from "@/assets/millicents-closet-assets/clothing/cutouts/navy-sweater.png";
import striped_tee from "@/assets/millicents-closet-assets/clothing/cutouts/striped-tee.png";
import white_lace_top from "@/assets/millicents-closet-assets/clothing/cutouts/white-lace-top.png";
import white_off_shoulder from "@/assets/millicents-closet-assets/clothing/cutouts/white-off-shoulder.png";
import white_shirt from "@/assets/millicents-closet-assets/clothing/cutouts/white-shirt.png";

const samples: [string, string, GarmentCategory, string][] = [
  ["argyle-sweater", "Argyle Sweater", "Tops", argyle_sweater.src],
  ["beige-waistcoat", "Beige Waistcoat", "Tops", beige_waistcoat.src],
  ["black-camisole", "Black Camisole", "Tops", black_camisole.src],
  ["black-jacket", "Black Jacket", "Outerwear", black_jacket.src],
  ["black-strapless-top", "Black Strapless Top", "Tops", black_strapless_top.src],
  ["black-sweater", "Black Sweater", "Tops", black_sweater.src],
  ["black-tee", "Black Tee", "Tops", black_tee.src],
  ["brown-corset", "Brown Corset", "Tops", brown_corset.src],
  ["brown-long-sleeve", "Brown Long Sleeve", "Tops", brown_long_sleeve.src],
  ["burgundy-tee", "Burgundy Tee", "Tops", burgundy_tee.src],
  ["burgundy-wrap-top", "Burgundy Wrap Top", "Tops", burgundy_wrap_top.src],
  ["cream-camisole", "Cream Camisole", "Tops", cream_camisole.src],
  ["cream-cardigan", "Cream Cardigan", "Outerwear", cream_cardigan.src],
  ["cream-lace-top", "Cream Lace Top", "Tops", cream_lace_top.src],
  ["cream-puff-sleeve", "Cream Puff Sleeve", "Tops", cream_puff_sleeve.src],
  ["navy-sweater", "Navy Sweater", "Tops", navy_sweater.src],
  ["striped-tee", "Striped Tee", "Tops", striped_tee.src],
  ["white-lace-top", "White Lace Top", "Tops", white_lace_top.src],
  ["white-off-shoulder", "White Off Shoulder", "Tops", white_off_shoulder.src],
  ["white-shirt", "White Shirt", "Tops", white_shirt.src],
  ["black-wide-leg-jeans", "Black Wide-Leg Jeans", "Bottoms", "/game-assets/black-wide-leg-jeans.png"],
];

export const studioFixtures: Garment[] = samples.map(([id, name, category, thumbnail]) => ({
  id: "fixture-" + id,
  name,
  category,
  metadata: { thumbnail },
}));

export const studioGarments = new Map(studioFixtures.map((garment) => [garment.id, garment]));
