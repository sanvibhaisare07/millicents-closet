type Outfit = {
  name: string;
  occasion: string;
  description: string;
  pieces: string[];
  color: string;
  mark: string;
};

const outfits: Outfit[] = [
  { name: "The campus classic", occasion: "College", description: "Easy layers for a full day out.", pieces: ["Knit vest", "White shirt", "Wide-leg denim"], color: "lavender", mark: "01" },
  { name: "Sunday in the city", occasion: "Casual", description: "Soft textures, made for wandering.", pieces: ["Rose cardigan", "Slip skirt", "Ballet flats"], color: "peach", mark: "02" },
  { name: "After-hours muse", occasion: "Party & occasions", description: "A little shimmer goes a long way.", pieces: ["Satin top", "Tailored trousers", "Gold hoops"], color: "wine", mark: "03" },
  { name: "The polished edit", occasion: "Formal", description: "A considered look that means business.", pieces: ["Blazer", "Silk cami", "Straight-leg pants"], color: "sage", mark: "04" },
];

const recentlyAdded = [
  { name: "Sunday knit", type: "Soft rose · Knitwear", symbol: "✳", color: "closet-rose" },
  { name: "Everyday denim", type: "Washed blue · Bottoms", symbol: "♢", color: "closet-blue" },
  { name: "Little satin top", type: "Champagne · Tops", symbol: "✧", color: "closet-cream" },
];

function Wordmark() {
  return <a href="#home" className="wordmark" aria-label="Millicent’s Closet home">millicent’s <span>closet</span><i>✳</i></a>;
}

function Sidebar() {
  const links = [["⌂", "Home", "#home"], ["♧", "My Closet", "#closet"], ["✳", "Discover Outfits", "#discover"], ["♡", "Saved Outfits", "#saved"], ["◉", "My Doll / Profile", "#profile"]];
  return <aside className="sidebar"><Wordmark /><p className="nav-label">YOUR LITTLE WORLD</p><nav aria-label="Main navigation">{links.map(([icon, label, href], index) => <a className={`nav-link${index === 0 ? " active" : ""}`} href={href} key={label}><span aria-hidden="true">{icon}</span>{label}{index === 0 && <i>•</i>}</a>)}</nav><div className="sidebar-note"><span>✿</span><p>Good style starts<br />with what you have.</p><small>A CLOSET, JUST FOR YOU</small></div><div className="sidebar-user"><div className="user-avatar">M</div><div><strong>Millicent</strong><small>Your style diary</small></div><span className="user-dots">···</span></div></aside>;
}

function Topbar() {
  return <header className="topbar"><div className="breadcrumb">YOUR STYLE SPACE <span>/</span> <b>HOME</b></div><div className="topbar-right"><span className="sample-pill"><i /> SAMPLE WARDROBE</span><button className="icon-button" aria-label="Notifications">♡<sup>1</sup></button><div className="user-avatar top-avatar">M</div></div></header>;
}

function OutfitArt({ color, large = false }: { color: string; large?: boolean }) {
  return <div className={`outfit-art ${color}${large ? " art-large" : ""}`} aria-hidden="true"><span className="art-sun" /><span className="art-spark spark-one">✳</span><span className="art-spark spark-two">✧</span><div className="garment garment-back" /><div className="garment garment-front" /><div className="art-caption">A LOOK TO LOVE <span>♡</span></div></div>;
}

function Welcome() {
  return <section className="welcome" id="home"><div className="welcome-copy"><p className="eyebrow"><span>✳</span> YOUR PERSONAL STYLE STUDIO</p><h1>A closet full of<br /><em>possibilities.</em></h1><p className="welcome-description">A little inspiration, a lot of you. Discover new ways to wear the pieces you already love.</p><a className="text-link" href="#discover">Find your next outfit <span>↗</span></a></div><div className="welcome-art"><div className="welcome-orbit orbit-one" /><div className="welcome-orbit orbit-two" /><div className="welcome-doll"><div className="doll-hair" /><div className="doll-head"><span>•</span><i>•</i><b>⌣</b></div><div className="doll-neck" /><div className="doll-body"><span>✿</span></div><div className="doll-arm arm-left" /><div className="doll-arm arm-right" /><div className="doll-leg leg-left" /><div className="doll-leg leg-right" /></div><span className="welcome-spark spark-a">✧</span><span className="welcome-spark spark-b">✳</span><div className="welcome-sticker">DRESSED<br />BY YOU <span>♡</span></div><div className="welcome-photo-label">YOUR STYLE, YOUR STORY <span>✦</span></div></div><span className="welcome-number">01 — YOUR DASHBOARD</span></section>;
}

function FeaturedOutfit() {
  return <section className="featured-section" aria-labelledby="featured-title"><div className="section-topline"><p className="eyebrow">A LITTLE INSPIRATION</p><span className="demo-note">SAMPLE RECOMMENDATION</span></div><article className="featured-card"><div className="featured-copy"><div className="featured-index">THE EDIT · 001</div><h2 id="featured-title">Soft mornings,<br /><em>strong coffee.</em></h2><p>A relaxed knit, your favorite lived-in denim, and nowhere in particular to be. Consider this your invitation to slow down.</p><div className="featured-details"><span>✳ CASUAL DAYS</span><span>3 PIECES FROM YOUR CLOSET</span></div><a className="wine-button" href="#discover">Explore this outfit <span>↗</span></a><div className="featured-pagination"><span className="pagination-active" /><span /><span /><span /><i>01 <b>/ 04</b></i></div></div><div className="featured-visual"><OutfitArt color="featured-look" large /><div className="sample-stamp">A SAMPLE<br />LOOK <span>✿</span></div><span className="visual-index">MC — 01</span></div></article></section>;
}

function OccasionCard({ outfit }: { outfit: Outfit }) {
  return <article className="occasion-card"><a href="#discover" className="occasion-image-link" aria-label={`Explore sample outfit: ${outfit.name}`}><OutfitArt color={outfit.color} /><span className="image-arrow">↗</span></a><div className="occasion-meta"><span>{outfit.occasion}</span><span>SAMPLE</span></div><h3>{outfit.name}</h3><p>{outfit.description}</p></article>;
}

function DiscoverSection() {
  return <section className="discover-section" id="discover"><div className="section-heading"><div><p className="eyebrow">DRESSED FOR THE MOMENT</p><h2>A mood for <em>every day.</em></h2></div><a className="text-link" href="#discover">Browse all looks <span>↗</span></a></div><div className="occasion-grid">{outfits.map((outfit) => <OccasionCard key={outfit.mark} outfit={outfit} />)}</div></section>;
}

function ClosetPreview() {
  return <section className="closet-section" id="closet"><div className="closet-pattern" aria-hidden="true"><span>✳</span><span>✧</span><span>♡</span></div><div className="closet-copy"><p className="eyebrow">A BOUTIQUE OF YOUR OWN</p><h2>Meet you in<br /><em>the closet.</em></h2><p>Your favorite pieces, all in one lovely place. The best outfit might be waiting right here.</p><a className="wine-button" href="#closet">Explore my closet <span>↗</span></a><span className="closet-footnote">SAMPLE CLOSET · 24 PIECES</span></div><div className="closet-rack-wrap"><div className="closet-rack-label">JUST HUNG <span>✧</span></div><div className="closet-rack"><div className="rack-bar" />{recentlyAdded.map((item, i) => <div className="hanger-item" key={item.name}><div className="hanger-hook" /><div className={`hanger-garment ${item.color}`}><span>{item.symbol}</span></div><small>0{i + 1}</small></div>)}</div><div className="rack-caption">A FEW NEW FAVORITES <span>♡</span></div></div></section>;
}

function RecentlyAdded() {
  return <section className="recent-section"><div className="section-heading compact-heading"><div><p className="eyebrow">FRESH FROM YOUR RAIL</p><h2>Recently <em>added.</em></h2></div><a className="text-link" href="#closet">See all pieces <span>↗</span></a></div><div className="recent-grid">{recentlyAdded.map((item) => <article className="recent-item" key={item.name}><div className={`recent-swatch ${item.color}`}><span>{item.symbol}</span><b>SAMPLE PIECE</b></div><div className="recent-item-copy"><div><h3>{item.name}</h3><p>{item.type}</p></div><button aria-label={`Save ${item.name}`} className="heart-button">♡</button></div></article>)}</div></section>;
}

function SavedSection() {
  return <section className="saved-section" id="saved"><div className="saved-heading"><p className="eyebrow">KEPT CLOSE, WORN OFTEN</p><h2>Your little <em>black book.</em></h2><p>Looks you loved enough to save for later.</p><a className="text-link" href="#saved">Visit saved outfits <span>↗</span></a></div><div className="saved-stack"><article className="saved-look"><OutfitArt color="lavender" /><div><span>COLLEGE · SAMPLE</span><h3>The campus classic</h3><small>Saved just for you <b>♡</b></small></div><span className="saved-mark">01</span></article><article className="saved-look offset-look"><OutfitArt color="peach" /><div><span>CASUAL · SAMPLE</span><h3>Sunday in the city</h3><small>Saved just for you <b>♡</b></small></div><span className="saved-mark">02</span></article></div></section>;
}

function ProfileShortcut() {
  return <section className="profile-section" id="profile"><div className="profile-mini"><div className="mini-doll"><span>✿</span></div><div><span className="profile-overline">A LITTLE MORE YOU</span><h2>One day, this will be <em>your doll.</em></h2><p>Your personal 2D style companion is getting dressed. She’ll be ready in a future milestone.</p></div><a className="profile-button" href="#profile">Meet your doll <span>↗</span></a></div></section>;
}

function Footer() { return <footer className="footer"><Wordmark /><span>MADE OF YOUR VERY OWN MAGIC <b>✳</b></span><a href="#home">BACK TO THE TOP ↑</a></footer>; }

export default function Home() {
  return <div className="dashboard"><Sidebar /><main className="main-content"><Topbar /><div className="page-content"><Welcome /><FeaturedOutfit /><DiscoverSection /><ClosetPreview /><RecentlyAdded /><SavedSection /><ProfileShortcut /><Footer /></div></main></div>;
}
