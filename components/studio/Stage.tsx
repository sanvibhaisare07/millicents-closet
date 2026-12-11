import Image from "next/image";
import background from "@/assets/millicents-closet-assets/studio/background-reconstructed.png";
import plant from "@/assets/millicents-closet-assets/studio/plant-reconstructed.png";
import Avatar from "./Avatar";
import { studioGarments } from "@/lib/studio/fixtures";
import type { SelectedGarmentLayers } from "@/lib/studio/outfits";

export default function Stage({ layers, onReset }: {
  layers: SelectedGarmentLayers;
  onReset: () => void;
}) {
  return (
    <section className="fashion-stage" aria-label="Studio preview">
      <Image src={background} alt="" fill preload sizes="(max-width: 800px) 100vw, 45vw" className="fashion-backdrop" />
      <div className="fashion-plant">
        <Image src={plant} alt="" />
        <span />
      </div>
      <div className="fashion-podium" aria-hidden="true"><span /></div>
      <div className="fashion-stage-avatar">
        <Avatar layers={layers} resolveFitting={(id) => studioGarments.get(id)?.metadata.fitting} />
      </div>
      <button type="button" className="fashion-button fashion-reset" onClick={onReset}>↻ Reset</button>
    </section>
  );
}
