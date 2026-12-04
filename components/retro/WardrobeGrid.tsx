"use client";

import Image from "next/image";
import type { ClothingCategory, WardrobeItem } from "@/lib/wardrobe";

export type ClosetFilter = "All" | "Tops" | "Bottoms" | "Accessories" | "Shoes";
const filters: ClosetFilter[] = ["Tops", "Bottoms", "Accessories", "Shoes"];

export default function WardrobeGrid({
  items,
  selectedIds,
  filter,
  onFilter,
  onSelect,
  onUpload,
  onUpdate,
}: {
  items: WardrobeItem[];
  selectedIds: string[];
  filter: ClosetFilter;
  onFilter: (filter: ClosetFilter) => void;
  onSelect: (item: WardrobeItem) => void;
  onUpload: () => void;
  onUpdate: (itemId: string, changes: Partial<WardrobeItem>) => void;
}) {
  const visible = items.filter((item) => filter === "All" || item.category === filter).slice(0, 6);
  return <section className="paint-wardrobe" aria-label="My wardrobe">
    <div className="wardrobe-title"><span>💗</span><strong>MY WARDROBE</strong><span>💗</span></div>
    <div className="wardrobe-filters" aria-label="Filter wardrobe">
      {filters.map((entry) => <button key={entry} className={filter === entry ? "filter-active" : ""} onClick={() => onFilter(filter === entry ? "All" : entry)} aria-pressed={filter === entry}><span aria-hidden="true">{entry === "Tops" ? "♟" : entry === "Bottoms" ? "♙" : entry === "Accessories" ? "♡" : "♧"}</span>{entry}</button>)}
    </div>
    <div className="retro-item-grid">
      {Array.from({ length: 10 }, (_, index) => {
        const item = visible[index];
        return item ? <div key={item.id} className="retro-item-slot"><button className={`retro-item-tile${selectedIds.includes(item.id) ? " item-on-doll" : ""}`} onClick={() => onSelect(item)} title={`Try on ${item.name}`} aria-label={`Try on ${item.name}`}>
          <Image src={item.listingAsset} alt={item.name} width={160} height={160} unoptimized/>
          <span>{item.name}</span>{selectedIds.includes(item.id) && <i aria-hidden="true">♥</i>}
        </button><details className="retro-item-details"><summary aria-label={`Edit ${item.name} details`} title="Edit clothing details">⚙</summary><div className="retro-item-editor"><label>Name<input value={item.name} onChange={(event) => onUpdate(item.id, { name: event.target.value, metadataSource: "user-entered" })}/></label><label>Main colour<input value={item.mainColour ?? ""} placeholder="Unknown" onChange={(event) => onUpdate(item.id, { mainColour: event.target.value || null, colours: event.target.value ? [{ name: event.target.value, hex: "#777777", proportion: 1, family: "unknown" }] : [], metadataSource: "user-entered" })}/></label><label>Style<input value={item.style ?? ""} placeholder="Unknown" onChange={(event) => onUpdate(item.id, { style: event.target.value || null, metadataSource: "user-entered" })}/></label><label>Occasions<input value={item.occasions?.join(", ") ?? ""} placeholder="casual, college" onChange={(event) => { const values = event.target.value.split(",").map((value) => value.trim().toLowerCase()).filter(Boolean) as import("@/lib/wardrobe").Occasion[]; onUpdate(item.id, { occasions: values.length ? values : null, metadataSource: "user-entered" }); }}/></label>{!item.avatarAsset && <small>Photo added for this session. Attach an aligned doll layer before try-on.</small>}</div></details></div> : <button key={`upload-${filter}-${index}`} className="retro-item-tile empty-tile" onClick={onUpload} title="Add a clothing photo"><span className="empty-hanger">＋</span><span>Add a piece</span></button>;
      })}
    </div>
    <div className="wardrobe-footnote"><span>✦</span> CLICK A PIECE TO TRY IT ON <span>✦</span></div>
  </section>;
}

export type { ClothingCategory };
