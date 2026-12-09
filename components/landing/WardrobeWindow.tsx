"use client";

import { useState } from "react";
import "./WardrobeWindow.css";

const categories = ["TOPS", "BOTTOMS", "ONE-PIECE", "OUTERWEAR"] as const;

export default function WardrobeWindow() {
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>(
    "TOPS",
  );

  return (
    <section className="wardrobe-window" aria-label="My wardrobe">
      <header className="wardrobe-window__title-bar">
        <div className="wardrobe-window__title">
          <span className="wardrobe-window__icon" aria-hidden="true" />
          <span>MY WARDROBE</span>
        </div>
        <div className="wardrobe-window__controls" aria-hidden="true">
          <span>_</span>
          <span>□</span>
          <span>×</span>
        </div>
      </header>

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

      <div className="wardrobe-window__scroll-area">
        <div className="wardrobe-window__placeholder-grid" aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div className="wardrobe-window__placeholder" key={index}>
              <span>＋</span>
            </div>
          ))}
        </div>

        <div className="wardrobe-window__empty-message" aria-live="polite">
          <span className="wardrobe-window__sparkle" aria-hidden="true">✧</span>
          <h2>Your closet is waiting!</h2>
          <p>
            No {activeCategory.toLowerCase()} yet. Add your favorite pieces and
            start creating looks with Millicent.
          </p>
        </div>
      </div>

      <footer className="wardrobe-window__footer">
        <button className="wardrobe-window__upload-button" type="button">
          <span aria-hidden="true">↑</span>
          UPLOAD CLOTHES
        </button>
        <small>Your style story starts here ✦</small>
      </footer>
    </section>
  );
}
