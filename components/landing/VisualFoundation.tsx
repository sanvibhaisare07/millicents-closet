import Image from "next/image";
import WardrobeWindow from "./WardrobeWindow";

export default function VisualFoundation() {
  return (
    <main className="visual-foundation" aria-label="Millicent's Closet">
      <div className="visual-foundation__background" aria-hidden="true" />
      <Image
        className="visual-foundation__doll"
        src="/images/base-doll.png"
        alt="Millicent, the base fashion doll"
        width={864}
        height={1152}
        priority
        draggable={false}
      />
      <WardrobeWindow />
    </main>
  );
}
