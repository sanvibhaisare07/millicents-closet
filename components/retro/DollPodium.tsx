"use client";

import Image from "next/image";
import type { AvatarConfiguration } from "@/lib/avatar-outfit";
import { defaultAvatarPlacement, type ClothingCategory, type WardrobeItem } from "@/lib/wardrobe";

const categories: ClothingCategory[] = ["Outerwear", "Dresses", "Tops", "Bottoms", "Shoes", "Bags", "Accessories"];

export default function DollPodium({ wardrobe, avatar, saved, onSave }: { wardrobe: WardrobeItem[]; avatar: AvatarConfiguration; saved: boolean; onSave: () => void }) {
  const itemFor = (category: ClothingCategory) => wardrobe.find((item) => item.id === avatar.layers[category]);
  return <section className="podium-scene" aria-label="Millicent wearing your outfit">
    <div className="scene-decor scene-heart">♡</div><div className="scene-decor scene-star star-one">☆</div><div className="scene-decor scene-star star-two">✦</div><div className="scene-decor scene-cloud cloud-top">☁</div><div className="scene-sparkle sparkle-a">✧</div><div className="scene-sparkle sparkle-b">✦</div><div className="scene-sparkle sparkle-c">✧</div>
    <div className="podium-caption"><span>✦ YOUR LOOK ✦</span><strong>MILLICENT</strong></div>
    <div className="crystal-rays"><i/><i/><i/></div>
    <div className="doll-on-podium"><Image className="podium-doll-base" src="/game-assets/millicent-doll-updated.png" alt="Brunette Millicent fashion doll" width={864} height={1152} priority/>{categories.map((category) => { const item = itemFor(category); if (!item?.avatarAsset) return null; const layerClass = category === "Outerwear" ? "doll-outerwear" : category === "Dresses" ? "doll-dress" : category === "Tops" ? "doll-top" : category === "Bottoms" ? "doll-bottom" : category === "Shoes" ? "doll-shoes" : category === "Bags" ? "doll-bag" : "doll-accessory"; const fit = item.avatarPlacement ?? defaultAvatarPlacement(category); return <Image key={item.id} className={`doll-garment ${layerClass}`} src={item.avatarAsset} alt={item.name} width={1024} height={1024} unoptimized style={{ left: `${fit.x}%`, top: `${fit.y}%`, width: `${fit.width}%`, height: `${fit.height}%`, transform: `rotate(${fit.rotation ?? 0}deg)` }}/>; })}<Image className="podium-doll-arms" src="/game-assets/millicent-front-arms.png" alt="" width={263} height={388} aria-hidden="true" unoptimized/></div>
    <div className="podium-glow"/><div className="neon-pedestal"><span/><i/><i/><i/><b/></div>
    <div className="podium-style-note">{wardrobe.filter((item) => Object.values(avatar.layers).includes(item.id)).map((item) => item.name).join("  ✦  ") || "YOUR DOLL, YOUR STYLE"}</div>
    <button className={`podium-save${saved ? " is-saved" : ""}`} onClick={onSave} aria-label={saved ? "Saved outfit" : "Save outfit"}>{saved ? "♥" : "♡"}</button>
  </section>;
}
