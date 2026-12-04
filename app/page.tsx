"use client";

import Image from "next/image";
import { useRef, useState, type ChangeEvent } from "react";

type Category = "Tops" | "Bottoms" | "Dresses" | "Shoes" | "Accessories";
type ClosetCategory = Category | "All";
type GamePanel = "Closet" | "Style ideas" | "Saved looks" | "My doll";
type Garment = { id: string; name: string; category: Category; image: string };
type Outfit = Record<Category, Garment | null>;
type SavedLook = { id: string; name: string; outfit: Outfit };

const categories: ClosetCategory[] = ["All", "Tops", "Bottoms", "Dresses", "Shoes", "Accessories"];
const wardrobe: Garment[] = [
  { id: "black-lace-top", name: "Lace-trim black top", category: "Tops", image: "/game-assets/black-lace-top.png" },
  { id: "wide-leg-jeans", name: "Wide-leg black jeans", category: "Bottoms", image: "/game-assets/black-wide-leg-jeans.png" },
];
const initialOutfit: Outfit = {
  Tops: null, Bottoms: null, Dresses: null, Shoes: null, Accessories: null,
};
const panels: { name: GamePanel; icon: string }[] = [
  { name: "Closet", icon: "♧" },
  { name: "Style ideas", icon: "✧" },
  { name: "Saved looks", icon: "♡" },
  { name: "My doll", icon: "♙" },
];

function GameHeader({ panel, onPanel }: { panel: GamePanel; onPanel: (panel: GamePanel) => void }) {
  return <header className="game-header"><a className="game-logo" href="#game-home" aria-label="Millicent’s Closet home"><span className="logo-heart">♥</span><span>millicent’s<em>closet!</em></span></a><nav className="game-nav" aria-label="Game menu">{panels.map((item) => <button key={item.name} className={`game-nav-button${panel === item.name ? " selected" : ""}`} onClick={() => onPanel(item.name)}><span>{item.icon}</span>{item.name}</button>)}</nav><div className="header-actions"><span className="demo-label"><i /> YOUR CLOSET</span><span className="header-heart" aria-hidden="true">♡</span></div></header>;
}

function DollStage({ outfit, onReset, onSave, saved }: { outfit: Outfit; onReset: () => void; onSave: () => void; saved: boolean }) {
  return <section className="doll-stage" aria-label="Your dress-up doll"><div className="stage-sky" /><div className="stage-sun" /><div className="stage-cloud cloud-one" /><div className="stage-cloud cloud-two" /><div className="stage-foliage foliage-left"><i /><i /><i /><i /></div><div className="stage-foliage foliage-right"><i /><i /><i /><i /></div><div className="stage-hearts"><span>♡</span><span>♡</span></div><div className="doll-label"><span className="label-star">✦</span> YOUR STYLE DOLL <span className="label-star">✦</span></div>
    <div className="doll-image-area"><Image className="doll-base" src="/game-assets/millicent-doll.png" alt="Millicent’s fashion doll" width={735} height={919} priority />{outfit.Tops && <Image className="doll-garment doll-top" src={outfit.Tops.image} alt={outfit.Tops.name} width={736} height={805} unoptimized />}{outfit.Bottoms && <Image className="doll-garment doll-bottom" src={outfit.Bottoms.image} alt={outfit.Bottoms.name} width={1152} height={2048} unoptimized />}{outfit.Dresses && <Image className="doll-garment doll-dress" src={outfit.Dresses.image} alt={outfit.Dresses.name} width={736} height={805} unoptimized />}{outfit.Shoes && <Image className="doll-garment doll-shoes" src={outfit.Shoes.image} alt={outfit.Shoes.name} width={100} height={100} unoptimized />}{outfit.Accessories && <Image className="doll-garment doll-accessory" src={outfit.Accessories.image} alt={outfit.Accessories.name} width={100} height={100} unoptimized />}</div>
    <div className="stage-nameplate"><span>✿</span><strong>MILLICENT</strong><span>✿</span></div><div className="stage-controls"><button className="stage-button reset-button" onClick={onReset}><span>↺</span> Reset</button><button className="stage-button save-button" onClick={onSave}><span>{saved ? "♥" : "♡"}</span> {saved ? "Saved!" : "Save look"}</button></div><span className="stage-footnote">MIX YOUR PIECES · MAKE IT YOURS</span></section>;
}

function GarmentTile({ item, selected, onClick }: { item: Garment; selected: boolean; onClick: () => void }) {
  return <button className={`garment-tile${selected ? " garment-selected" : ""}`} onClick={onClick} title={`Try ${item.name}`}><span className="garment-hanger" aria-hidden="true">⌒</span><span className="garment-art"><Image src={item.image} alt="" width={100} height={100} unoptimized /></span><span className="garment-title">{item.name}</span>{selected && <span className="garment-check">♥</span>}</button>;
}

function ClosetPanel({ panel, category, setCategory, wardrobeItems, outfit, onWear, onUpload, uploadRef, search, setSearch, savedLooks, onApplySaved, onRemoveSaved, onTrySample }: {
  panel: GamePanel; category: ClosetCategory; setCategory: (category: ClosetCategory) => void; wardrobeItems: Garment[]; outfit: Outfit; onWear: (item: Garment) => void;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void; uploadRef: React.RefObject<HTMLInputElement | null>; search: string; setSearch: (value: string) => void;
  savedLooks: SavedLook[]; onApplySaved: (look: SavedLook) => void; onRemoveSaved: (id: string) => void; onTrySample: () => void;
}) {
  return <aside className={`closet-panel panel-${panel.toLowerCase().replaceAll(" ", "-")}`}><Image className="closet-cabinet" src="/game-assets/open-pink-closet.png" alt="Pink walk-in closet shelves" width={1200} height={896} priority />
    <div className="closet-heading"><div className="closet-overline">MILLICENT’S LITTLE WORLD</div><h1>{panel === "Closet" ? "My Closet" : panel === "Style ideas" ? "Style ideas" : panel === "Saved looks" ? "My lookbook" : "My doll"}</h1><span className="closet-heart">♥ ♥ ♥</span></div>
    {panel === "Closet" && <div className="closet-content"><label className="closet-search"><span>⌕</span><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a favorite piece…" aria-label="Search clothing" /></label><div className="closet-categories" role="tablist" aria-label="Closet categories">{categories.map((name) => <button role="tab" aria-selected={name === category} key={name} className={name === category ? "category-current" : ""} onClick={() => setCategory(name)}>{name}<span>{name === "All" ? wardrobeItems.length : wardrobeItems.filter((item) => item.category === name).length}</span></button>)}</div><div className="hanger-rail"><span>♡</span><i /><span>♡</span></div><div className="closet-garments">{wardrobeItems.filter((item) => (category === "All" || item.category === category) && item.name.toLowerCase().includes(search.toLowerCase())).map((item) => <GarmentTile key={item.id} item={item} selected={outfit[item.category]?.id === item.id} onClick={() => onWear(item)} />)}<button className="add-garment" onClick={() => uploadRef.current?.click()}><span>＋</span><strong>Add your clothes</strong><small>UPLOAD A PHOTO</small></button></div><input ref={uploadRef} className="hidden-upload" type="file" accept="image/*" multiple onChange={onUpload} aria-label="Add clothing photos" /><div className="closet-note"><span>✧</span> Your real clothes belong here! <small>PHOTOS STAY IN THIS SESSION</small></div></div>}
    {panel === "Style ideas" && <div className="game-panel-content ideas-content"><div className="ideas-banner"><span>✦ A LOOK FROM YOUR CLOSET ✦</span><strong>Everyday cool</strong><p>Black lace and relaxed denim make an easy outfit for a casual day.</p><button onClick={onTrySample}>Try this look <span>➜</span></button></div><div className="idea-occasion-row"><span>♡ CASUAL</span><span>2 CLOSET PIECES</span></div><p className="ideas-note">Sample styling suggestion using the pieces currently in your wardrobe.</p></div>}
    {panel === "Saved looks" && <div className="game-panel-content saved-content">{savedLooks.length === 0 ? <div className="empty-lookbook"><span>♡</span><strong>Your lookbook is waiting!</strong><p>Dress your doll, then tap “Save look” to keep an outfit here.</p></div> : savedLooks.map((look) => <article className="saved-look-card" key={look.id}><span className="saved-heart">♥</span><div><small>YOUR SAVED LOOK</small><h2>{look.name}</h2><p>{Object.values(look.outfit).filter(Boolean).length} pieces in this look</p></div><button onClick={() => onApplySaved(look)}>Wear it</button><button className="remove-saved" aria-label={`Remove ${look.name}`} onClick={() => onRemoveSaved(look.id)}>×</button></article>)}</div>}
    {panel === "My doll" && <div className="game-panel-content doll-info"><span className="doll-info-heart">♡</span><h2>Your fashion doll</h2><p>This is Millicent, ready for a look from your closet.</p><div className="doll-details"><span>✿</span><div><strong>Her look changes with you</strong><small>Choose real pieces from the wardrobe to dress her.</small></div></div><div className="doll-details"><span>✧</span><div><strong>Personal avatar settings</strong><small>Hair, features, and profile saving are coming later.</small></div></div></div>}
    <div className="closet-footer"><span>✧</span> PICK A PIECE & MAKE SOME MAGIC <span>✧</span></div>
  </aside>;
}

function GameMenu({ panel, onPanel }: { panel: GamePanel; onPanel: (panel: GamePanel) => void }) {
  return <nav className="game-menu" aria-label="Quick game menu">{panels.map((item) => <button key={item.name} title={item.name} aria-label={item.name} className={panel === item.name ? "menu-current" : ""} onClick={() => onPanel(item.name)}>{item.icon}</button>)}<span className="menu-divider" /><span className="menu-badge">?</span></nav>;
}

export default function Home() {
  const [panel, setPanel] = useState<GamePanel>("Closet");
  const [category, setCategory] = useState<ClosetCategory>("All");
  const [wardrobeItems, setWardrobeItems] = useState<Garment[]>(wardrobe);
  const [outfit, setOutfit] = useState<Outfit>(initialOutfit);
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [search, setSearch] = useState("");
  const uploadRef = useRef<HTMLInputElement>(null);
  const onWear = (item: Garment) => setOutfit((current) => item.category === "Dresses" ? { ...current, Tops: null, Bottoms: null, Dresses: item } : { ...current, Dresses: null, [item.category]: item });
  const onUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const uploadCategory: Category = category === "All" ? "Tops" : category;
    const additions = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/")).map((file, index) => ({ id: `user-piece-${Date.now()}-${index}`, name: file.name.replace(/\.[^.]+$/, "").slice(0, 26) || "My new piece", category: uploadCategory, image: URL.createObjectURL(file) }));
    if (additions.length) { setWardrobeItems((current) => [...current, ...additions]); setOutfit((current) => ({ ...current, [uploadCategory]: additions[0] })); }
    event.target.value = "";
  };
  const onSave = () => {
    const name = `${outfit.Tops?.name ?? outfit.Dresses?.name ?? "New"} look`;
    setSavedLooks((current) => [{ id: `${Date.now()}`, name, outfit: { ...outfit } }, ...current]);
    setPanel("Saved looks");
  };
  const onReset = () => setOutfit({ ...initialOutfit });
  const onTrySample = () => { setOutfit({ Tops: wardrobe[0], Bottoms: wardrobe[1], Dresses: null, Shoes: null, Accessories: null }); setPanel("Closet"); };
  return <main className="game-shell" id="game-home"><div className="game-frame"><GameHeader panel={panel} onPanel={setPanel} /><div className="game-workspace"><GameMenu panel={panel} onPanel={setPanel} /><DollStage outfit={outfit} onReset={onReset} onSave={onSave} saved={savedLooks.some((look) => Object.values(look.outfit).map((item) => item?.id).join("|") === Object.values(outfit).map((item) => item?.id).join("|"))} /><ClosetPanel panel={panel} category={category} setCategory={setCategory} wardrobeItems={wardrobeItems} outfit={outfit} onWear={onWear} onUpload={onUpload} uploadRef={uploadRef} search={search} setSearch={setSearch} savedLooks={savedLooks} onApplySaved={(look) => { setOutfit({ ...look.outfit }); setPanel("Closet"); }} onRemoveSaved={(id) => setSavedLooks((current) => current.filter((look) => look.id !== id))} onTrySample={onTrySample} /></div><footer className="game-footer"><div className="footer-mark"><span>♥</span> MY CLOSET</div><div className="footer-hint">A LITTLE PLAY, A LOT OF YOU <i>✦</i></div><div className="footer-counter">{wardrobeItems.length} PIECES <span>♡</span></div></footer></div></main>;
}
