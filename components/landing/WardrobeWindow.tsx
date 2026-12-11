"use client";

import Image from "next/image";
import { useState } from "react";
import "./WardrobeWindow.css";

const categories = ["TOPS", "BOTTOMS", "ONE-PIECE", "OUTERWEAR"] as const;

export default function WardrobeWindow() {
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>(
    "TOPS",
  );

  return (
    <section className="wardrobe-window" aria-label="My wardrobe">
      <Image
        className="wardrobe-window__artwork"
        src="/images/wardrobe.png"
        alt=""
        width={864}
        height={1152}
        draggable={false}
        priority
      />

      <div className="wardrobe-window__categories" role="group" aria-label="Clothing category">
        {categories.map((category) => (
          <button
            className="wardrobe-window__category"
            type="button"
            key={category}
            aria-pressed={activeCategory === category}
            onClick={() => setActiveCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      <div className="wardrobe-window__scroll-area" aria-label="Wardrobe items">
        <div className="wardrobe-window__placeholder-grid" aria-hidden="true">
          {Array.from({ length: 20 }, (_, index) => (
            <div className="wardrobe-window__placeholder" key={index} />
          ))}
        </div>
        <div className="wardrobe-window__empty-message" aria-live="polite">
          <span aria-hidden="true">✧</span>
          <h2>Your wardrobe is empty!</h2>
          <p>No {activeCategory.toLowerCase()} yet. Add your favorite pieces to start styling.</p>
        </div>
      </div>

      <footer className="wardrobe-window__footer">
        {["Restyle", "Generate", "Save"].map((action) => (
          <button className="wardrobe-window__action-button" type="button" key={action}>
            {action}
          </button>
        ))}
      </footer>
    </section>
  );
}
