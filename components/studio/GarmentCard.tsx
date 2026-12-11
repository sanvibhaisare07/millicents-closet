import Image from "next/image";
import type { Garment } from "@/lib/studio/outfits";

export default function GarmentCard({ garment, selected, onSelect }: {
  garment: Garment;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const content = (
    <>
      {garment.metadata.thumbnail && (
        <Image src={garment.metadata.thumbnail} alt="" width={134} height={100} unoptimized />
      )}
      <span>{garment.name}</span>
    </>
  );
  return onSelect ? (
    <button type="button" className="fashion-garment" aria-pressed={selected} onClick={onSelect}>{content}</button>
  ) : <div className="fashion-garment">{content}</div>;
}
