"use client";

import { useRef, useState, type ChangeEvent, type ReactNode, type RefObject } from "react";
import Image from "next/image";

type Category = "Tops" | "Bottoms" | "Shoes" | "Accessories";
type Panel = "Closet" | "Outfit ideas" | "Saved looks" | "My doll";
type ClothingItem = {
  id: string;
  name: string;
  category: Category;
  color: string;
  detail: string;
  image?: string;
};

const categories: Category[] = ["Tops", "Bottoms", "Shoes", "Accessories"];
const starterClothes: ClothingItem[] = [
  { id: "top-rose", name: "Rosy daydream", category: "Tops", color: "#fa72bd", detail: "♡" },
  { id: "top-sparkle", name: "Starry sweetheart", category: "Tops", color: "#9b65d6", detail: "✦" },
  { id: "top-buttercup", name: "Buttercup knit", category: "Tops", color: "#ffd45f", detail: "✿" },
  { id: "top-sky", name: "Cloud nine", category: "Tops", color: "#73cfdd", detail: "✧" },
  { id: "bottom-pink", name: "Pink parade", category: "Bottoms", color: "#f55ea9", detail: "✦" },
  { id: "bottom-denim", name: "Dream denim", category: "Bottoms", color: "#6095d6", detail: "♢" },
  { id: "bottom-lilac", name: "Lilac twirl", category: "Bottoms", color: "#a17bd4", detail: "✿" },
  { id: "bottom-mint", name: "Minty fresh", category: "Bottoms", color: "#75c9aa", detail: "♡" },
  { id: "shoes-heart", name: "Heart heels", category: "Shoes", color: "#ed539f", detail: "♡" },
  { id: "shoes-star", name: "Star steps", category: "Shoes", color: "#805bcc", detail: "✦" },
  { id: "shoes-cloud", name: "Cloud sneakers", category: "Shoes", color: "#fff1d6", detail: "✧" },
  { id: "accessory-bow", name: "Pretty in a bow", category: "Accessories", color: "#eb5c9f", detail: "🎀" },
  { id: "accessory-crown", name: "Main character", category: "Accessories", color: "#e9b73e", detail: "♛" },
  { id: "accessory-star", name: "A little sparkle", category: "Accessories", color: "#ad72de", detail: "✧" },
];

const recommendations = [
  { name: "Pink lemonade", occasion: "COLLEGE CRUSH", top: "top-rose", bottom: "bottom-denim", shoes: "shoes-heart", reason: "A happy pink pop meets your favorite denim." },
  { name: "Starlight soirée", occasion: "PARTY TIME", top: "top-sparkle", bottom: "bottom-lilac", shoes: "shoes-star", reason: "A little lilac and a little sparkle make magic." },
  { name: "Saturday sunshine", occasion: "CASUAL DAY", top: "top-buttercup", bottom: "bottom-mint", shoes: "shoes-cloud", reason: "Sunshine yellow and mint bring the weekend mood." },
];

function Doll({ outfit, hairColor }: { outfit: Record<Category, ClothingItem | null>; hairColor: string }) {
  const darkHair = hairColor === "#d3a04e" ? "#876128" : hairColor === "#3f5675" ? "#273447" : hairColor === "#8e77af" ? "#57476f" : "#482923";
  const top = outfit.Tops;
  const bottom = outfit.Bottoms;
  const accessory = outfit.Accessories;
  const shoes = outfit.Shoes;
  return <svg className="fashion-doll" viewBox="0 0 260 555" role="img" aria-label="Your paper-doll avatar wearing your selected outfit">
    <defs>
      <linearGradient id="hair" x2="1" y2="1"><stop stopColor={hairColor}/><stop offset=".52" stopColor={darkHair}/><stop offset="1" stopColor="#36212a"/></linearGradient>
      <linearGradient id="skin" x2=".8" y2="1"><stop stopColor="#ffdcba"/><stop offset="1" stopColor="#dc9877"/></linearGradient>
      <linearGradient id="skirt" x2=".8" y2="1"><stop stopColor={bottom?.color || "#ea64ba"}/><stop offset="1" stopColor={bottom?.color || "#c24194"}/></linearGradient>
      <linearGradient id="shirt" x2=".8" y2="1"><stop stopColor={top?.color || "#f36db5"}/><stop offset="1" stopColor={top?.color || "#c84790"}/></linearGradient>
      <filter id="softShadow"><feDropShadow dx="0" dy="6" stdDeviation="5" floodColor="#803f8b" floodOpacity=".22"/></filter>
    </defs>
    <ellipse cx="131" cy="535" rx="75" ry="11" fill="#824c9b" opacity=".24"/>
    <path d="M86 158c-20 9-26 32-26 72l-9 135 19 4 24-126 16-56zM174 158c20 8 27 28 29 67l8 139-20 4-21-126-16-57z" fill="url(#hair)"/>
    <path d="M106 287c-5 35-2 91 1 132l-3 93c0 13 9 19 18 11l14-98 7-105 5 104 15 95c2 11 17 9 18-1l-3-111c5-44 3-87-5-120z" fill="url(#skin)"/>
    <path d="M103 168c-17 8-25 23-28 55l-12 122c-1 11 16 15 20 4l33-103 10-59zM158 168c17 7 26 23 29 54l14 123c2 11-15 16-20 5l-34-101-12-62z" fill="url(#skin)"/>
    <path d="M105 153v29c12 17 38 18 51-1v-27z" fill="url(#skin)"/>
    <path d="M88 94c0-45 19-69 46-69s47 25 47 70l-4 55c-2 32-19 48-44 48s-42-17-44-48z" fill="url(#skin)"/>
    <path d="M82 118c-5-62 17-97 57-97 29 0 48 19 53 56l-8 42-11-21-6-38c-11 8-22 12-40 14-12 1-25 0-36-6l-1 48-7 20z" fill="url(#hair)"/>
    <path d="M95 52c-20 22-22 52-18 94-17 35-10 67 0 88 12-6 15-23 16-42l6-67zM178 56c19 20 25 45 24 74 16 39 13 77 0 101-13-7-17-26-18-45l-7-65z" fill="url(#hair)"/>
    <path d="M112 112q8-7 16 0M146 112q8-7 16 0" fill="none" stroke="#653c36" strokeWidth="2.5" strokeLinecap="round"/>
    <ellipse cx="122" cy="122" rx="2.5" ry="4" fill="#463038"/><ellipse cx="153" cy="122" rx="2.5" ry="4" fill="#463038"/>
    <path d="M132 124l-2 12 5 1" fill="none" stroke="#cc8a78" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M124 146q10 8 20-1" fill="none" stroke="#b85f72" strokeWidth="2" strokeLinecap="round"/>
    <ellipse cx="112" cy="137" rx="7" ry="4" fill="#ef8e97" opacity=".42"/><ellipse cx="162" cy="137" rx="7" ry="4" fill="#ef8e97" opacity=".42"/>
    <path d="M102 173q30-19 58 0l17 22-13 80q-29 21-64 0l-13-80z" fill="url(#shirt)" stroke="#fff4fb" strokeWidth="3" filter="url(#softShadow)"/>
    <path d="M118 171l13 21 14-21" fill="#fff4fb"/><path d="M131 194v67" stroke="#fff4fb" strokeWidth="3"/>
    <g fill="#fff7fc" opacity=".9"><path d="M108 214l3 5 6 1-5 4 1 6-5-3-5 3 1-6-5-4 6-1z"/><path d="M153 218l2 4 5 1-4 3 1 5-4-2-4 2 1-5-4-3 5-1z"/><circle cx="132" cy="209" r="2"/><circle cx="132" cy="228" r="2"/><circle cx="132" cy="246" r="2"/></g>
    <path d="M100 267h67l22 90-27 27h-63l-28-27z" fill="url(#skirt)" stroke="#fff4fb" strokeWidth="3" filter="url(#softShadow)"/>
    <path d="M75 355q53 15 113 0" fill="none" stroke="#ffd7ec" strokeWidth="4"/>
    <path d="M95 283l17 79M119 274l9 91M149 275l-3 90M165 283l-15 77" stroke="#fff" strokeWidth="2" opacity=".28"/>
    <path d="M106 506q-14 1-20 10-5 6 3 10h35q6-8-3-16l-2-5zM163 506q-14 1-20 10-5 6 3 10h35q6-8-3-16l-2-5z" fill={shoes?.color || "#ee5eaa"} stroke="#fff5fb" strokeWidth="2"/>
    <g transform="translate(130 274)" fill="#fff2f8" opacity=".9"><text textAnchor="middle" fontSize="15">{top?.detail || "♡"}</text></g>
    {accessory && <g transform="translate(131 42)" filter="url(#softShadow)"><path d="M-2 0C-28-29-36 8-3 15M2 0C28-29 36 8 3 15" fill={accessory.color} stroke="#fff5fb" strokeWidth="3"/><circle cy="6" r="6" fill="#ffedaa"/></g>}
    <g fill="#f9d374"><circle cx="101" cy="146" r="3"/><circle cx="162" cy="146" r="3"/></g>
  </svg>;
}

function GarmentDrawing({ item }: { item: ClothingItem }) {
  if (item.image) return <Image className="uploaded-garment" src={item.image} alt={item.name} width={74} height={74} unoptimized />;
  return <svg viewBox="0 0 80 80" className={`garment-drawing garment-${item.category.toLowerCase()}`} aria-hidden="true">
    {item.category === "Tops" && <><path d="M28 13 18 20 7 36l10 7 6-8v33h34V35l6 8 10-7-11-16-11-7-11 9z" fill={item.color} stroke="#fff7fd" strokeWidth="2.2" strokeLinejoin="round"/><path d="M28 13q12 15 24 0M39 24v40" fill="none" stroke="#fff7fd" strokeWidth="2"/><text x="40" y="48" textAnchor="middle" fill="white" fontSize="12">{item.detail}</text></>}
    {item.category === "Bottoms" && <><path d="M20 14h40l-4 55H43l-3-28-4 28H21z" fill={item.color} stroke="#fff7fd" strokeWidth="2.2" strokeLinejoin="round"/><path d="M21 23h38M40 16v25" stroke="#fff" strokeWidth="2" opacity=".8"/><text x="40" y="22" textAnchor="middle" fill="white" fontSize="10">{item.detail}</text></>}
    {item.category === "Shoes" && <><path d="M14 47q10 3 17-12h10q1 14 12 15l10 4q8 4 4 11H15q-7-7-1-18z" fill={item.color} stroke="#fff7fd" strokeWidth="2.5" strokeLinejoin="round"/><path d="M21 57h43" stroke="#fff" strokeWidth="2"/><text x="39" y="48" textAnchor="middle" fill="white" fontSize="11">{item.detail}</text></>}
    {item.category === "Accessories" && <><path d="M20 22q20-24 40 0l-3 10q-17-10-34 0z" fill={item.color} stroke="#fff7fd" strokeWidth="2.5"/><path d="M40 9l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z" fill="#fff0a1" stroke="white" strokeWidth="1.5"/><text x="40" y="64" textAnchor="middle" fontSize="16">{item.detail}</text></>}
  </svg>;
}

function Sparkle({ className = "" }: { className?: string }) { return <span className={`sparkle ${className}`} aria-hidden="true">✦</span>; }

function Header({ panel, setPanel, resetLook }: { panel: Panel; setPanel: (panel: Panel) => void; resetLook: () => void }) {
  const tabs: { label: Panel; icon: string }[] = [{ label: "Closet", icon: "♧" }, { label: "Outfit ideas", icon: "✧" }, { label: "Saved looks", icon: "♡" }, { label: "My doll", icon: "♙" }];
  return <header className="game-header"><a className="game-logo" href="#home"><span className="logo-flower">✿</span><span>millicent’s<em>closet!</em></span></a><nav className="game-nav" aria-label="Game sections">{tabs.map((tab) => <button key={tab.label} className={`game-nav-button${panel === tab.label ? " selected" : ""}`} onClick={() => setPanel(tab.label)}><span>{tab.icon}</span>{tab.label}</button>)}</nav><div className="header-actions"><span className="demo-label"><i /> DEMO CLOSET</span><button className="round-action sound-button" aria-label="Sound off">♫</button><button className="round-action reset-button" onClick={resetLook} aria-label="Reset doll outfit">↺</button></div></header>;
}

function WardrobePanel({ panel, category, setCategory, clothes, outfit, wearItem, uploadClothes, recommendations: recs, wearRecommendation, savedNames, removeSaved, fileRef, query, setQuery, hairColor, setHairColor }: {
  panel: Panel; category: Category; setCategory: (category: Category) => void; clothes: ClothingItem[]; outfit: Record<Category, ClothingItem | null>;
  wearItem: (item: ClothingItem) => void; uploadClothes: (event: ChangeEvent<HTMLInputElement>) => void; recommendations: typeof recommendations;
  wearRecommendation: (rec: (typeof recommendations)[number]) => void; savedNames: string[]; removeSaved: (name: string) => void; fileRef: RefObject<HTMLInputElement | null>; query: string; setQuery: (query: string) => void; hairColor: string; setHairColor: (color: string) => void;
}) {
  return <section className="wardrobe-panel"><div className="panel-top"><div><div className="panel-kicker">YOUR VERY OWN</div><h2>{panel === "Closet" ? "Dream closet" : panel === "Outfit ideas" ? "Style studio" : panel === "Saved looks" ? "Lookbook" : "Doll details"}</h2></div><button className="panel-more" aria-label="More wardrobe options">•••</button></div>
    {panel === "Closet" && <>
      <label className="wardrobe-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find a favourite piece" aria-label="Search clothing in your closet" /></label>
      <div className="category-tabs" role="tablist" aria-label="Clothing categories">{categories.map((name) => <button role="tab" aria-selected={category === name} className={category === name ? "category-active" : ""} key={name} onClick={() => setCategory(name)}>{name}<span>{clothes.filter((item) => item.category === name).length}</span></button>)}</div>
      <div className="item-grid">{clothes.filter((item) => item.category === category && item.name.toLowerCase().includes(query.toLowerCase())).map((item, index) => <button className={`clothing-tile${outfit[category]?.id === item.id ? " tile-selected" : ""}`} key={item.id} onClick={() => wearItem(item)} title={`Try ${item.name}`}><span className="tile-number">0{index + 1}</span><GarmentDrawing item={item} /><span className="tile-name">{item.name}</span>{outfit[category]?.id === item.id && <span className="tile-check">✓</span>}</button>)}
        <button className="add-piece-tile" onClick={() => fileRef.current?.click()}><span>＋</span><b>Add a piece</b><small>FROM YOUR PHOTOS</small></button>
      </div>
      <input ref={fileRef} className="hidden-upload" type="file" accept="image/*" multiple onChange={uploadClothes} aria-label="Add clothing photos to your closet" />
      <div className="upload-tip"><span>✦</span> Your photos stay in this browser preview for now.</div>
    </>}
    {panel === "Outfit ideas" && <div className="ideas-panel"><div className="ideas-banner"><span>✦ YOUR MIX & MATCH MAGIC ✦</span><strong>Looks made from<br />your closet.</strong><small>SAMPLE STYLE SUGGESTIONS</small></div>{recs.map((rec, i) => <article className="idea-card" key={rec.name}><div className={`idea-swatch swatch-${i}`}><span>✧</span><b>LOOK 0{i + 1}</b></div><div className="idea-copy"><small>{rec.occasion}</small><h3>{rec.name}</h3><p>{rec.reason}</p><button onClick={() => wearRecommendation(rec)}>Try this look <span>→</span></button></div></article>)}</div>}
    {panel === "Saved looks" && <div className="saved-panel"><div className="saved-banner"><span>♡</span><strong>Your favorite<br />fashion moments.</strong><small>SAVED ON THIS DEVICE</small></div>{savedNames.length === 0 ? <div className="empty-saved"><span>♡</span><strong>Your lookbook is waiting!</strong><p>Put together an outfit and tap “Save this look” to keep it close.</p><button onClick={() => setCategory("Tops")}>Back to the closet</button></div> : savedNames.map((name, i) => <article className="saved-mini" key={`${name}-${i}`}><span className={`saved-mini-art saved-art-${i % 3}`}>✧</span><div><small>LOOK 0{i + 1} · YOUR MIX</small><h3>{name}</h3><p>Saved in your lookbook</p></div><button aria-label={`Remove ${name}`} onClick={() => removeSaved(name)}>×</button></article>)}</div>}
    {panel === "My doll" && <div className="doll-panel"><div className="doll-panel-card"><div className="doll-badge">✿</div><strong>Your style, your doll!</strong><span>A little fashion muse, made by you.</span><small>AVATAR STUDIO · PREVIEW</small></div><div className="customize-group"><label>HAIR COLOR <span>♡</span></label><div className="color-options">{["#563337", "#95522d", "#d3a04e", "#8e77af", "#3f5675"].map((color) => <button key={color} style={{ background: color }} aria-label={`Select hair color ${color}`} aria-pressed={hairColor === color} className={hairColor === color ? "color-selected" : ""} onClick={() => setHairColor(color)} />)}</div></div><div className="customize-group"><label>STYLE MOOD · COMING SOON</label><div className="mood-options"><span>✨ Sweet</span><span>🌈 Playful</span><span>⭐ Glam</span></div></div><p className="panel-future-note">Hair color previews now. Saving a personal avatar will come in a future milestone.</p></div>}
    <div className="panel-footer"><span>✧</span><span>ALL THE PIECES YOU LOVE, IN ONE PLACE</span><span>♡</span></div>
  </section>;
}

function LeftToolRail({ active, setActive, children }: { active: Panel; setActive: (panel: Panel) => void; children: ReactNode }) {
  const tools: { panel: Panel; icon: string; title: string }[] = [{ panel: "Closet", icon: "♧", title: "Closet" }, { panel: "Outfit ideas", icon: "✦", title: "Outfit ideas" }, { panel: "Saved looks", icon: "♡", title: "Saved looks" }, { panel: "My doll", icon: "♙", title: "My doll" }];
  return <aside className="tool-rail" aria-label="Quick sections">{tools.map((tool) => <button key={tool.panel} className={`rail-button${active === tool.panel ? " rail-active" : ""}`} onClick={() => setActive(tool.panel)} title={tool.title}><span>{tool.icon}</span></button>)}<div className="rail-spacer" />{children}</aside>;
}

function DressingRoom({ outfit, hairColor }: { outfit: Record<Category, ClothingItem | null>; hairColor: string }) {
  return <section className="dressing-room" aria-label="Virtual dress-up room"><div className="room-top"><span className="room-tag"><i /> YOUR DRESS-UP ROOM</span><span className="room-number">STUDIO 01 <b>✦</b></span></div><div className="dressing-backdrop"><div className="room-sunburst" /><div className="room-mirror"><div className="mirror-inner" /></div><div className="room-plant"><span>✿</span><span>❧</span><span>❧</span></div><div className="room-shelf"><span>✿</span><span>♡</span><span>✧</span></div><Sparkle className="room-spark room-spark-a" /><Sparkle className="room-spark room-spark-b" /><Sparkle className="room-spark room-spark-c" /><div className="doll-stage"><div className="stage-halo" /><Doll outfit={outfit} hairColor={hairColor} /><div className="stage-plinth"><span>✿</span><b>MILLICENT</b><span>✿</span></div></div><div className="hanger-rack"><span className="rack-caption">TODAY’S STYLE</span><div className="rack-line" />{(Object.values(outfit).filter(Boolean) as ClothingItem[]).slice(0, 3).map((item, i) => <div className="rack-charm" key={item.id} style={{ left: `${19 + i * 28}%`, color: item.color }}><span>⌒</span><i>{item.detail}</i></div>)}</div><div className="room-floor" /></div><div className="room-caption"><span><b>✦</b> Mix, match, make it yours!</span><span>{Object.values(outfit).filter(Boolean).length} PIECES IN THIS LOOK</span></div></section>;
}

function BottomBar({ outfit, onSave, onReset, saved }: { outfit: Record<Category, ClothingItem | null>; onSave: () => void; onReset: () => void; saved: boolean }) {
  return <footer className="game-bottom"><div className="bottom-collection"><div className="collection-icon">♡</div><div><span>YOUR COLLECTION</span><b>Little pieces, big personality</b></div><div className="collection-thumbnails">{categories.map((category) => <span className={`collection-thumb ${outfit[category] ? "has-item" : ""}`} key={category} style={{ backgroundColor: outfit[category]?.color }} title={outfit[category]?.name || `No ${category.toLowerCase()} selected`}>{outfit[category] ? outfit[category]?.detail : "＋"}</span>)}</div></div><div className="bottom-tip"><span>✧</span> Pick a piece to dress your doll <span>✧</span></div><div className="bottom-actions"><button className="reset-look" onClick={onReset}>↺ <span>Start again</span></button><button className="save-look" onClick={onSave}>{saved ? "✓ Saved!" : "♡ Save this look"}<span>✧</span></button></div></footer>;
}

export default function Home() {
  const [panel, setPanel] = useState<Panel>("Closet");
  const [category, setCategory] = useState<Category>("Tops");
  const [query, setQuery] = useState("");
  const [hairColor, setHairColor] = useState("#9c583a");
  const [clothes, setClothes] = useState<ClothingItem[]>(starterClothes);
  const [outfit, setOutfit] = useState<Record<Category, ClothingItem | null>>({ Tops: starterClothes[0], Bottoms: starterClothes[5], Shoes: starterClothes[8], Accessories: starterClothes[11] });
  const [savedNames, setSavedNames] = useState<string[]>([]);
  const [currentLookName, setCurrentLookName] = useState("Pink lemonade");
  const fileRef = useRef<HTMLInputElement>(null);
  const wearItem = (item: ClothingItem) => { setOutfit((current) => ({ ...current, [item.category]: item })); setCurrentLookName("My mix & match look"); };
  const resetLook = () => {
    setOutfit({ Tops: null, Bottoms: null, Shoes: null, Accessories: null });
    setCurrentLookName("My new creation");
  };
  const uploadClothes = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const newItems = files.filter((file) => file.type.startsWith("image/")).map((file, index) => ({
      id: `my-photo-${Date.now()}-${index}`,
      name: file.name.replace(/\.[^.]+$/, "").slice(0, 24) || "My new piece",
      category,
      color: "#f08ab7",
      detail: "♡",
      image: URL.createObjectURL(file),
    }));
    setClothes((existing) => [...existing, ...newItems]);
    if (newItems[0]) wearItem(newItems[0]);
    event.target.value = "";
  };
  const wearRecommendation = (recommendation: (typeof recommendations)[number]) => {
    const next: Record<Category, ClothingItem | null> = {
      Tops: clothes.find((item) => item.id === recommendation.top) ?? null,
      Bottoms: clothes.find((item) => item.id === recommendation.bottom) ?? null,
      Shoes: clothes.find((item) => item.id === recommendation.shoes) ?? null,
      Accessories: outfit.Accessories,
    };
    setOutfit(next);
    setCurrentLookName(recommendation.name);
    setPanel("Closet");
  };
  const saveLook = () => {
    setSavedNames((saved) => saved.includes(currentLookName) ? saved : [currentLookName, ...saved]);
    setPanel("Saved looks");
  };
  const removeSaved = (name: string) => setSavedNames((saved) => saved.filter((savedName) => savedName !== name));
  return <main className="game-shell" id="home"><div className="game-frame"><Header panel={panel} setPanel={setPanel} resetLook={resetLook} /><div className="game-workspace"><LeftToolRail active={panel} setActive={setPanel}><div className="rail-help" title="Every closet starts with a little magic">?</div></LeftToolRail><DressingRoom outfit={outfit} hairColor={hairColor} /><WardrobePanel panel={panel} category={category} setCategory={setCategory} clothes={clothes} outfit={outfit} wearItem={wearItem} uploadClothes={uploadClothes} recommendations={recommendations} wearRecommendation={wearRecommendation} savedNames={savedNames} removeSaved={removeSaved} fileRef={fileRef} query={query} setQuery={setQuery} hairColor={hairColor} setHairColor={setHairColor} /></div><BottomBar outfit={outfit} onSave={saveLook} onReset={resetLook} saved={savedNames.includes(currentLookName)} /><div className="game-copyright"><span>MILLICENT’S CLOSET</span><span>✧ A LITTLE PLAY, A LOT OF YOU ✧</span><span>DEMO VERSION</span></div></div></main>;
}
