import Image from "next/image";
import base from "@/assets/millicents-closet-assets/doll/base.png";
import frontHair from "@/assets/millicents-closet-assets/doll/front-hair-mask.png";
import frontBody from "@/assets/millicents-closet-assets/doll/front-body-mask.png";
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

export default function Avatar({
  appearance = defaultAppearance,
  layers = {},
  resolveFitting,
  onFittingError,
}: {
  appearance?: AvatarAppearance;
  layers?: SelectedGarmentLayers;
  resolveFitting?: (id: string) => AvatarLayer | undefined;
  onFittingError?: (asset: string) => void;
}) {
  const fittedLayers = garmentOrder.map((category) => {
    const id = layers[category];
    return [category, id ? resolveFitting?.(id) : undefined] as const;
  });
  const showFixedOcclusion = appearance === defaultAppearance && fittedLayers.some(([, layer]) => layer);
  const outerClip = fittedLayers.find(([slot]) => slot === "Outerwear")?.[1]?.underlayerClip;
  const orderedLayers = [
    ["shadow", appearance.shadow],
    ["base", appearance.base],
    ...fittedLayers,
    ["foreground", appearance.foreground],
    ["hair", showFixedOcclusion ? appearance.base : appearance.hair],
    ["body", showFixedOcclusion ? appearance.base : undefined],
  ] as const;

  return (
    <div className="fashion-avatar" role="img" aria-label="Millicent avatar"
      style={{ aspectRatio: appearance.width + " / " + appearance.height }}>
      {orderedLayers.map(([name, layer]) => {
        const mask = showFixedOcclusion ? (name === "hair" ? frontHair.src : name === "body" ? frontBody.src : undefined) : undefined;
        const fitted = fittedLayers.some(([slot]) => slot === name);
        return layer && <Image key={fitted ? `${name}:${layer.src}` : name} alt="" src={layer.src}
          width={layer.width} height={layer.height}
          unoptimized loading={name === "base" ? "eager" : undefined} data-avatar-layer={name}
          onError={fitted && onFittingError ? () => onFittingError(layer.src) : undefined}
          style={{
            left: 100 * layer.x / appearance.width + "%",
            top: 100 * layer.y / appearance.height + "%",
            width: 100 * layer.width / appearance.width + "%",
            height: 100 * layer.height / appearance.height + "%",
            clipPath: name === "Tops" || name === "Dresses" ? outerClip : undefined,
            ...(mask ? { maskImage: `url(${mask})`, maskMode: "alpha", maskSize: "100% 100%", maskRepeat: "no-repeat" } : {}),
          }} />
      })}
    </div>
  );
}
