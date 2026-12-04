"use client";

import Image from "next/image";
import type { AvatarConfiguration } from "@/lib/avatar-outfit";
import type { ClothingCategory, WardrobeItem } from "@/lib/wardrobe";

const categories: ClothingCategory[] = ["Outerwear", "Dresses", "Tops", "Bottoms", "Shoes", "Bags", "Accessories"];

export default function DollPodium({ wardrobe, avatar, saved, onSave }: { wardrobe: WardrobeItem[]; avatar: AvatarConfiguration; saved: boolean; onSave: () => void }) {
  const itemFor = (category: ClothingCategory) => wardrobe.find((item) => item.id === avatar.layers[category]);
  return <section className="podium-scene" aria-label="Millicent wearing your outfit">
    <div className="scene-decor scene-heart">♡</div><div className="scene-decor scene-star star-one">☆</div><div className="scene-decor scene-star star-two">✦</div><div className="scene-decor scene-cloud cloud-top">☁</div><div className="scene-sparkle sparkle-a">✧</div><div className="scene-sparkle sparkle-b">✦</div><div className="scene-sparkle sparkle-c">✧</div>
    <div className="podium-caption"><span>✦ YOUR LOOK ✦</span><strong>MILLICENT</strong></div>
    <div className="crystal-rays"><i/><i/><i/></div>
    <div className="doll-on-podium"><Image className="podium-doll-base" src="/game-assets/millicent-doll.png" alt="Brunette Millicent fashion doll" width={896} height={1200} priority/>{categories.map((category) => { const item = itemFor(category); if (!item?.avatarAsset) return null; const layerClass = category === "Outerwear" ? "doll-outerwear" : category === "Dresses" ? "doll-dress" : category === "Tops" ? "doll-top" : category === "Bottoms" ? "doll-bottom" : category === "Shoes" ? "doll-shoes" : category === "Bags" ? "doll-bag" : "doll-accessory"; return <Image key={item.id} className={`doll-garment ${layerClass}`} src={item.avatarAsset} alt={item.name} width={1024} height={1024} unoptimized/>; })}</div>
    <div className="podium-glow"/><div className="neon-pedestal"><span/><i/><i/><i/><b/></div>
    <div className="podium-style-note">{wardrobe.filter((item) => Object.values(avatar.layers).includes(item.id)).map((item) => item.name).join("  ✦  ") || "YOUR DOLL, YOUR STYLE"}</div>
    <button className={`podium-save${saved ? " is-saved" : ""}`} onClick={onSave} aria-label={saved ? "Saved outfit" : "Save outfit"}>{saved ? "♥" : "♡"}</button>
  </section>;
}
