import type { ClothingCategory, OutfitSelection, WardrobeItem } from "./wardrobe.ts";

export interface AvatarConfiguration {
  id: string;
  customizations: {
    skinTone: string;
    bodyShape: string;
    hairstyle: string;
    hairColour: string;
    face: string;
  };
  layers: OutfitSelection;
}

export interface AvatarUpdateResult {
  avatar: AvatarConfiguration;
  warnings: string[];
}

export function applyRecommendedOutfit(
  avatar: AvatarConfiguration,
  selectedItemIds: string[],
  wardrobe: WardrobeItem[],
): AvatarUpdateResult {
  const nextLayers: OutfitSelection = {};
  const warnings: string[] = [];

  for (const itemId of selectedItemIds) {
    const item = wardrobe.find((entry) => entry.id === itemId);
    if (!item) {
      warnings.push(`Wardrobe item ${itemId} is no longer available.`);
      continue;
    }
    if (!item.avatarAsset) {
      warnings.push(`${item.name} has no compatible avatar layer and was not applied.`);
      continue;
    }
    nextLayers[item.category] = item.id;
  }

  if (nextLayers.Dresses) {
    delete nextLayers.Tops;
    delete nextLayers.Bottoms;
  }

  return {
    avatar: { ...avatar, layers: nextLayers },
    warnings,
  };
}

export function applyManualWardrobeItem(
  avatar: AvatarConfiguration,
  item: WardrobeItem,
): AvatarUpdateResult {
  if (!item.avatarAsset) {
    return {
      avatar,
      warnings: [`${item.name} has no compatible avatar layer and cannot be tried on yet.`],
    };
  }
  const layers = { ...avatar.layers };
  if (item.category === "Dresses") {
    delete layers.Tops;
    delete layers.Bottoms;
  } else {
    delete layers.Dresses;
  }
  layers[item.category as ClothingCategory] = item.id;
  return { avatar: { ...avatar, layers }, warnings: [] };
}
