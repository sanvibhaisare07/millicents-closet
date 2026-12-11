import Link from "next/link";

export default function HomePage() {
  return (
    <div className="fashion-page">
      <h1>Welcome to Millicent’s Closet</h1>
      <p>Browse your wardrobe, put pieces together in Studio, and revisit your saved looks.</p>
      <div className="fashion-actions">
        <Link className="fashion-button primary" href="/studio">Open Studio</Link>
        <Link className="fashion-button" href="/wardrobe">View Wardrobe</Link>
      </div>
      <section className="fashion-panel">
        <h2>Personal recommendations</h2>
        <p>Personalised recommendations will appear here when the stylist is connected.</p>
      </section>
    </div>
  );
}
