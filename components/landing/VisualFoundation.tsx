"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import MillicentStylistWindow from "./MillicentStylistWindow";
import WardrobeWindow from "./WardrobeWindow";

const background = { width: 1860, height: 846 };
const podium = { x: 1065, feetY: 728 };
const dollImage = {
  width: 1086,
  height: 1448,
  visibleCenterX: 537,
  visibleFeetY: 1417,
};

export default function VisualFoundation() {
  const sceneRef = useRef<HTMLElement>(null);
  const dollRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const scene = sceneRef.current;
    const doll = dollRef.current;
    if (!scene || !doll) return;

    const mobileViewport = window.matchMedia("(max-width: 600px)");
    const updateAlignment = () => {
      const width = scene.clientWidth;
      const height = scene.clientHeight;
      if (!width || !height) return;

      const isMobile = mobileViewport.matches;
      const scale = Math.max(width / background.width, height / background.height);
      const renderedWidth = background.width * scale;
      const renderedHeight = background.height * scale;
      const backgroundX = (width - renderedWidth) * (isMobile ? 0.66 : 0.5);
      const backgroundY = (height - renderedHeight) * (isMobile ? 0.5 : 1);
      const platformX = backgroundX + podium.x * scale;
      const platformY = backgroundY + podium.feetY * scale;
      const dollHeight = Math.min(
        height * (isMobile ? 0.583 : 0.77),
        760,
        Math.max(1, width - 24) * (dollImage.height / dollImage.width),
      );
      const dollWidth = dollHeight * (dollImage.width / dollImage.height);

      doll.style.inset = "auto";
      doll.style.transform = "none";
      doll.style.left = `${platformX - (dollImage.visibleCenterX / dollImage.width) * dollWidth}px`;
      doll.style.top = `${platformY - (dollImage.visibleFeetY / dollImage.height) * dollHeight}px`;
      doll.style.height = `${dollHeight}px`;
    };

    const observer = new ResizeObserver(updateAlignment);
    observer.observe(scene);
    mobileViewport.addEventListener("change", updateAlignment);
    updateAlignment();

    return () => {
      observer.disconnect();
      mobileViewport.removeEventListener("change", updateAlignment);
    };
  }, []);

  return (
    <main ref={sceneRef} className="visual-foundation" aria-label="Millicent's Closet">
      <div className="visual-foundation__background" aria-hidden="true" />
      <Image
        ref={dollRef}
        className="visual-foundation__doll"
        src="/images/base-doll.png"
        alt="Millicent, the base fashion doll"
        width={1086}
        height={1448}
        priority
        draggable={false}
      />
      <WardrobeWindow />
      <MillicentStylistWindow />
    </main>
  );
}
