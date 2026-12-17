import Image from "next/image";
import type { Garment } from "@/lib/studio/outfits";

export default function GarmentCard({ garment, selected, onSelect, onOpen, status, compact }: {
  garment: Garment;
  selected?: boolean;
  onSelect?: () => void;
  onOpen?: () => void;
  status?: string;
  compact?: boolean;
}) {
  const image = garment.metadata.thumbnail ?? garment.metadata.originalImage;
  const content = (
    <>
      {image && (
        <Image src={image} alt="" width={134} height={100} unoptimized />
      )}
      <span className={compact ? "studio-garment-name" : undefined} aria-hidden={compact || undefined}>
        {garment.name}{status && <small className="wardrobe-card-status">{status}</small>}
      </span>
    </>
  );
  return onSelect ? (
    <button type="button" className="fashion-garment" aria-pressed={selected}
      aria-label={compact ? garment.name : undefined} onClick={onSelect}>{content}</button>
  ) : onOpen ? (
    <button type="button" className="fashion-garment" aria-haspopup="dialog" aria-label={"View " + garment.name}
      onClick={onOpen}>{content}</button>
  ) : <div className="fashion-garment">{content}</div>;
}
