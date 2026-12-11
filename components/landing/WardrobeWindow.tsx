"use client";

import Image from "next/image";
import { useState } from "react";
import "./WardrobeWindow.css";

const categories = ["All", "Tops", "Bottoms", "One-piece", "Outerwear"] as const;
type Category = (typeof categories)[number];

const emptyStateCopy: Record<Category, string> = {
  All: "No clothes yet.",
  Tops: "No tops yet.",
  Bottoms: "No bottoms yet.",
  "One-piece": "No one-piece items yet.",
  Outerwear: "No outerwear yet.",
};

function CategoryIcon({ category }: { category: Category }) {
  return (
    <svg
      className="wardrobe-window__category-icon"
      viewBox="0 0 18 18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {category === "All" && (
        <>
          <rect x="2.25" y="2.25" width="5" height="5" rx="0.6" />
          <rect x="10.75" y="2.25" width="5" height="5" rx="0.6" />
          <rect x="2.25" y="10.75" width="5" height="5" rx="0.6" />
          <rect x="10.75" y="10.75" width="5" height="5" rx="0.6" />
        </>
      )}
      {category === "Tops" && (
        <path d="m5.2 2.5-3 1.8 1.1 3 1.7-.8v8.9h9V6.5l1.7.8 1.1-3-3-1.8-2.1 1.5H7.3L5.2 2.5Z" />
      )}
      {category === "Bottoms" && (
        <path d="M4.1 2.4h9.8l1.1 13.2H9.8l-.8-7.1-.8 7.1H3l1.1-13.2Z" />
      )}
      {category === "One-piece" && (
        <path d="M6.2 2.5h5.6l-.5 3.2 1.6 1.5 2.6 7.9H2.5l2.6-7.9 1.6-1.5-.5-3.2Z" />
      )}
      {category === "Outerwear" && (
        <path d="m5 2.6-3 2.1 1 4 1.5-.8v7.6h9V7.9l1.5.8 1-4-3-2.1-2 1.5H7l-2-1.5Z M9 4.1v11.4" />
      )}
    </svg>
  );
}

export default function WardrobeWindow() {
  const [activeCategory, setActiveCategory] = useState<Category>("All");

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
            <CategoryIcon category={category} />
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
          <p>{emptyStateCopy[activeCategory]} Add your favorite pieces to start styling.</p>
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
