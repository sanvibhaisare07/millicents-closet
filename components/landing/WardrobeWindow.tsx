"use client";

import { useState } from "react";
import styles from "./WardrobeWindow.module.css";

const categories = ["TOPS", "BOTTOMS", "ONE-PIECE", "OUTERWEAR"] as const;

export default function WardrobeWindow() {
  const [activeCategory, setActiveCategory] = useState<(typeof categories)[number]>(
    "TOPS",
  );

  return (
    <section className={styles.window} aria-label="My wardrobe">
      <header className={styles.titleBar}>
        <div className={styles.title}>
          <span className={styles.wardrobeIcon} aria-hidden="true" />
          <span>MY WARDROBE</span>
        </div>
        <div className={styles.windowControls} aria-hidden="true">
          <span>_</span>
          <span>□</span>
          <span>×</span>
        </div>
      </header>

      <div className={styles.categories} role="group" aria-label="Clothing category">
        {categories.map((category) => (
          <button
            className={styles.category}
            type="button"
            key={category}
            aria-pressed={activeCategory === category}
            onClick={() => setActiveCategory(category)}
          >
            {category}
          </button>
        ))}
      </div>

      <div className={styles.scrollArea}>
        <div className={styles.placeholderGrid} aria-hidden="true">
          {Array.from({ length: 6 }, (_, index) => (
            <div className={styles.placeholder} key={index}>
              <span>＋</span>
            </div>
          ))}
        </div>

        <div className={styles.emptyMessage} aria-live="polite">
          <span className={styles.sparkle} aria-hidden="true">✧</span>
          <h2>Your closet is waiting!</h2>
          <p>
            No {activeCategory.toLowerCase()} yet. Add your favorite pieces and
            start creating looks with Millicent.
          </p>
        </div>
      </div>

      <footer className={styles.footer}>
        <button className={styles.uploadButton} type="button">
          <span aria-hidden="true">↑</span>
          UPLOAD CLOTHES
        </button>
        <small>Your style story starts here ✦</small>
      </footer>
    </section>
  );
}
