import Image from "next/image";
import base from "@/assets/millicents-closet-assets/doll/base.png";
import calibration from "@/lib/fitting/avatar.json";
import type { AvatarAppearance, AvatarLayer, GarmentCategory, SelectedGarmentLayers } from "@/lib/studio/outfits";

const defaultAppearance: AvatarAppearance = {
  width: base.width,
  height: base.height,
  base: { src: base.src, x: 0, y: 0, width: base.width, height: base.height },
};

const { top, bottom } = calibration.visibleBounds;

export const stageAvatarPlacement = {
  widthPerSceneHeight: 0.875 * calibration.width / (bottom - top),
  bootX: 100 * calibration.bootCenterX / calibration.width + "%",
  bootY: 100 * bottom / calibration.height + "%",
  lowerPadding: 100 * (calibration.height - bottom) / calibration.height + "%",
};

const garmentOrder: GarmentCategory[] = ["Bottoms", "Tops", "Dresses", "Outerwear"];
const frontHairClip = `polygon(${calibration.frontHairOutlinePixels.map(([x, y]) =>
  `${100 * x / calibration.width}% ${100 * y / calibration.height}%`).join(", ")})`;

export default function Avatar({
  appearance = defaultAppearance,
  layers = {},
  resolveFitting,
}: {
  appearance?: AvatarAppearance;
  layers?: SelectedGarmentLayers;
  resolveFitting?: (id: string) => AvatarLayer | undefined;
}) {
  const fittedLayers = garmentOrder.map((category) => {
    const id = layers[category];
    return [category, id ? resolveFitting?.(id) : undefined] as const;
  });
  const showFrontHair = appearance === defaultAppearance && fittedLayers.some(([, layer]) => layer);
  const orderedLayers = [
    ["shadow", appearance.shadow],
    ["base", appearance.base],
    ...fittedLayers,
    ["foreground", appearance.foreground],
    ["hair", showFrontHair ? appearance.base : appearance.hair],
  ] as const;

  return (
    <div className="fashion-avatar" role="img" aria-label="Millicent avatar"
      style={{ aspectRatio: appearance.width + " / " + appearance.height }}>
      {orderedLayers.map(([name, layer]) => layer && (
        <Image key={name} alt="" src={layer.src} width={layer.width} height={layer.height}
          unoptimized loading={name === "base" ? "eager" : undefined} data-avatar-layer={name}
          style={{
            left: 100 * layer.x / appearance.width + "%",
            top: 100 * layer.y / appearance.height + "%",
            width: 100 * layer.width / appearance.width + "%",
            height: 100 * layer.height / appearance.height + "%",
            clipPath: name === "hair" && showFrontHair ? frontHairClip : undefined,
          }} />
      ))}
    </div>
  );
}
