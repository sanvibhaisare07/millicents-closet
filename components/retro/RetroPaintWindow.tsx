"use client";

import Image from "next/image";
import type { WardrobeItem } from "@/lib/wardrobe";
import WardrobeGrid, { type ClosetFilter } from "./WardrobeGrid";

const tools = ["↖", "✎", "▧", "▱", "◉", "╱", "▭", "▢", "✿", "A", "◌", "⌁", "▰", "▰"];

export default function RetroPaintWindow({
  items, selectedIds, filter, onFilter, onSelect, onUpload, onUpdate, onBack, onNext, onEnd,
}: {
  items: WardrobeItem[];
  selectedIds: string[];
  filter: ClosetFilter;
  onFilter: (filter: ClosetFilter) => void;
  onSelect: (item: WardrobeItem) => void;
  onUpload: () => void;
  onUpdate: (itemId: string, changes: Partial<WardrobeItem>) => void;
  onBack: () => void;
  onNext: () => void;
  onEnd: () => void;
}) {
  return <section className="paint-window" aria-label="untitled - Paint wardrobe studio">
    <div className="paint-titlebar"><span className="paint-app-icon">▧</span><strong>untitled - Paint</strong><div className="window-controls"><button aria-label="Minimize">_</button><button aria-label="Maximize">□</button><button aria-label="Close">×</button></div></div>
    <div className="paint-menubar">{["File", "Edit", "View", "Image", "Colors", "Help"].map((label) => <span key={label}>{label}</span>)}</div>
    <div className="paint-canvas-row"><div className="paint-tools" aria-label="Paint tool palette">{tools.map((icon, index) => <span className={index === 0 ? "tool-current" : ""} key={`${icon}-${index}`}>{icon}</span>)}<div className="paint-color-swatches"><i/><i/><i/><i/></div></div>
      <div className="portrait-frame"><div className="portrait-art"><Image src="/game-assets/millicent-doll.png" alt="Close-up portrait of Millicent, a brunette fashion doll" fill priority sizes="(max-width: 800px) 90vw, 44vw"/><div className="portrait-glints"><i>✦</i><i>✧</i><i>✦</i></div></div></div>
    </div>
    <WardrobeGrid items={items} selectedIds={selectedIds} filter={filter} onFilter={onFilter} onSelect={onSelect} onUpload={onUpload} onUpdate={onUpdate}/>
    <nav className="pixel-navigation" aria-label="Outfit navigation"><button onClick={onBack}>BACK</button><button onClick={onNext}>NEXT</button><button onClick={onEnd}>END</button></nav>
  </section>;
}

export type { ClosetFilter };
