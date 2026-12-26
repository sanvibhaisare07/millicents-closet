import Image from "next/image";
import type { CSSProperties } from "react";
import background from "@/assets/millicents-closet-assets/studio/background-reconstructed.png";
import plant from "@/assets/millicents-closet-assets/studio/plant-reconstructed.png";
import resetIcon from "@/assets/millicents-closet-assets/icons/reference-crops/reset.png";
import Avatar, { stageAvatarPlacement } from "./Avatar";
import type { AvatarLayer, SelectedGarmentLayers } from "@/lib/studio/outfits";

export default function Stage({ layers, tuck, onReset, resolveFitting, onFittingError, zoom }: {
  layers: SelectedGarmentLayers;
  tuck?: "auto" | "untucked" | "tucked" | "front";
  onReset: () => void;
  resolveFitting: (id: string) => AvatarLayer | undefined;
  onFittingError: (asset: string) => void;
  zoom: number;
}) {
  const placement = {
    "--avatar-width-scale": stageAvatarPlacement.widthPerSceneHeight,
    "--avatar-boot-x": stageAvatarPlacement.bootX,
    "--avatar-boot-y": stageAvatarPlacement.bootY,
    "--avatar-lower-padding": stageAvatarPlacement.lowerPadding,
    "--avatar-zoom": zoom,
  } as CSSProperties;
  return (
    <section className="fashion-stage" aria-label="Studio preview">
      <Image src={background} alt="" fill preload sizes="(max-width: 800px) 100vw, 45vw" className="fashion-backdrop" />
      <div className="fashion-plant">
        <Image src={plant} alt="" />
        <span />
      </div>
      <div className="fashion-podium" aria-hidden="true"><span /></div>
      <div className="fashion-stage-avatar" style={placement}>
        <Avatar layers={layers} tuck={tuck} resolveFitting={resolveFitting} onFittingError={onFittingError} />
      </div>
      <button type="button" className="fashion-button fashion-reset" onClick={onReset}
        aria-label="Reset outfit" title="Reset outfit">
        <Image src={resetIcon} alt="" width={20} height={20} />
        Reset
      </button>
    </section>
  );
}
