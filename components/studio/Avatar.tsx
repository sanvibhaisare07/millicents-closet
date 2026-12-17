import Image from "next/image";
import base from "@/assets/millicents-closet-assets/doll/base.png";
import type { AvatarAppearance, AvatarLayer, GarmentCategory, SelectedGarmentLayers } from "@/lib/studio/outfits";

const defaultAppearance: AvatarAppearance = {
  width: base.width,
  height: base.height,
  base: { src: base.src, x: 0, y: 0, width: base.width, height: base.height },
};

// Measured from the booted base PNG at alpha >= 32. Coordinates are in the full source canvas.
const visibleTop = 13;
const visibleBottom = 1995;
const bootCenter = 375;

export const stageAvatarPlacement = {
  widthPerSceneHeight: 0.875 * base.width / (visibleBottom - visibleTop),
  bootX: 100 * bootCenter / base.width + "%",
  bootY: 100 * visibleBottom / base.height + "%",
  lowerPadding: 100 * (base.height - visibleBottom) / base.height + "%",
};

const garmentOrder: GarmentCategory[] = ["Bottoms", "Tops", "Dresses", "Outerwear"];

export default function Avatar({
  appearance = defaultAppearance,
  layers = {},
  resolveFitting,
}: {
  appearance?: AvatarAppearance;
  layers?: SelectedGarmentLayers;
  resolveFitting?: (id: string) => AvatarLayer | undefined;
}) {
  const orderedLayers = [
    ["shadow", appearance.shadow],
    ["base", appearance.base],
    ...garmentOrder.map((category) => {
      const id = layers[category];
      return [category, id ? resolveFitting?.(id) : undefined] as const;
    }),
    ["foreground", appearance.foreground],
    ["hair", appearance.hair],
  ] as const;

  return (
    <div className="fashion-avatar" role="img" aria-label="Millicent avatar"
      style={{ aspectRatio: appearance.width + " / " + appearance.height }}>
      {orderedLayers.map(([name, layer]) => layer && (
        <Image key={name} alt="" src={layer.src} width={layer.width} height={layer.height}
          unoptimized loading={name === "base" ? "eager" : undefined}
          style={{
            left: 100 * layer.x / appearance.width + "%",
            top: 100 * layer.y / appearance.height + "%",
            width: 100 * layer.width / appearance.width + "%",
            height: 100 * layer.height / appearance.height + "%",
          }} />
      ))}
    </div>
  );
}
