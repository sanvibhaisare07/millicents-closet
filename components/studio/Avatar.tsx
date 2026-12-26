import Image from "next/image";
import base from "@/assets/millicents-closet-assets/doll/base.png";
import baseVisibility from "@/assets/millicents-closet-assets/doll/base-visibility.png";
import visibility from "@/assets/millicents-closet-assets/doll/garment-visibility.png";
import calibration from "@/lib/fitting/avatar.json";
import { layerTransform } from "@/lib/studio/adjustments";
import { outerAllowance, positionedFit, riseProjection, waistOverlap } from "@/lib/studio/outfits";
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
  tuck = "auto",
  contactShadow = true,
  resolveFitting,
  onFittingError,
}: {
  appearance?: AvatarAppearance;
  layers?: SelectedGarmentLayers;
  contactShadow?: boolean;
  tuck?: "auto" | "tucked" | "untucked" | "front";
  resolveFitting?: (id: string) => AvatarLayer | undefined;
  onFittingError?: (asset: string) => void;
}) {
  const fittedLayers = garmentOrder.map((category) => {
    const id = layers[category];
    return [category, id ? resolveFitting?.(id) : undefined] as const;
  });
  const outerClip = fittedLayers.find(([slot]) => slot === "Outerwear")?.[1]?.underlayerClip;
  const allowance = outerAllowance(fittedLayers[2][1]?.fitting ?? fittedLayers[1][1]?.fitting,
    fittedLayers[3][1]?.fitting);
  const overlap = waistOverlap(positionedFit(fittedLayers[1][1], false), positionedFit(fittedLayers[0][1], true), tuck);
  if (overlap.waistbandInFront && !overlap.mask) {
    [fittedLayers[0], fittedLayers[1]] = [fittedLayers[1], fittedLayers[0]];
  }
  const orderedLayers = [
    ["shadow", appearance.shadow],
    ["base", appearance.base],
    ...fittedLayers,
    ["foreground", appearance.foreground],
    ["hair", appearance.hair],
  ] as const;

  return (
    <div className="fashion-avatar" role="img" aria-label="Millicent avatar"
      style={{ aspectRatio: appearance.width + " / " + appearance.height }}>
      {orderedLayers.map(([name, layer]) => {
        const fitted = fittedLayers.some(([slot]) => slot === name);
        const mask = appearance !== defaultAppearance ? undefined
          : name === "base" ? baseVisibility.src : fitted ? visibility.src : undefined;
        const cut = name === "Tops" && mask && overlap.mask;
        if (!layer) return null;
        const rise = riseProjection(name === "Bottoms" ? layer : undefined);
        const clip = name === "Bottoms" && overlap.bottomClip
          ? "polygon(" + overlap.bottomClip.map(([x,y]) => (100*x)+"% "+(100*y)+"%").join(",") + ")"
          : name === "Tops" || name === "Dresses" ? outerClip : undefined;
        return <span key={fitted ? `${name}:${layer.src}` : name} style={{
          position: "absolute", inset: 0, clipPath: clip,
          ...(mask ? { maskImage: `url(${mask})`, maskMode: "alpha", maskSize: "100% 100%", maskRepeat: "no-repeat" } : {}),
          ...(cut ? {
            maskImage: `url(${mask}), ${cut}`,
            maskComposite: "subtract", maskSize: "100% 100%, 100% 100%",
          } : {}),
        }}>
          <Image alt="" src={layer.src}
          width={layer.width} height={layer.height}
          unoptimized loading={name === "base" ? "eager" : undefined} data-avatar-layer={name}
          onError={fitted && onFittingError ? () => onFittingError(layer.src) : undefined}
          style={{
            clipPath: rise.scale !== 1 ? `inset(${100*rise.pivot}% 0 0)` : undefined,
            left: 100 * layer.x / appearance.width + "%",
            top: 100 * layer.y / appearance.height + "%",
            width: 100 * layer.width / appearance.width + "%",
            height: 100 * layer.height / appearance.height + "%",
            transform: fitted ? layerTransform(layer.adjustment, name === "Outerwear" ? allowance : 1, calibration) : undefined,
            transformOrigin: fitted ? `${100 * calibration.landmarks.waistCenter[0]}% ${100 *
              (name === "Bottoms" ? calibration.landmarks.waistCenter[1] : calibration.landmarks.neckBase[1])}%` : undefined,
            filter: contactShadow && name === "Tops" && layers.Bottoms && !overlap.waistbandInFront
              ? "drop-shadow(0 1px 1px rgba(55, 34, 23, .14))" : undefined,
          }} />
          {rise.scale !== 1 && <span style={{
            position: "absolute", inset: 0,
            transform: layerTransform(layer.adjustment, 1, calibration),
            transformOrigin: `${100*calibration.landmarks.waistCenter[0]}% ${100*calibration.landmarks.waistCenter[1]}%`,
          }}>
            <Image alt="" unoptimized src={layer.src} width={layer.width} height={layer.height}
              style={{ inset: 0, width: "100%", height: "100%",
                transform: `scaleY(${rise.scale})`, transformOrigin: `50% ${100*rise.pivot}%`,
                clipPath: `inset(0 0 calc(${100*(1-rise.pivot)}% - 0.5px))` }} />
          </span>}
        </span>;
      })}
    </div>
  );
}
