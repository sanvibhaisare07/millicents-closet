"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { fetchWardrobe } from "@/lib/studio/wardrobe-client";
import type { WardrobeGarment } from "@/lib/studio/wardrobe-contract";

type Snapshot = { garments: WardrobeGarment[] | null; error: string };
type Change = { upsert: WardrobeGarment[] } | { remove: string };

type WardrobeState = Snapshot & {
  refresh: () => Promise<void>;
  applyChange: (change: Change) => void;
};

const WardrobeContext = createContext<WardrobeState | null>(null);

export function WardrobeProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [snapshot, setSnapshot] = useState<Snapshot>({ garments: null, error: "" });
  const request = useRef<AbortController | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);

  const refresh = useCallback(async () => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const garments = await fetchWardrobe(controller.signal);
      if (!controller.signal.aborted) setSnapshot({ garments, error: "" });
    } catch (error) {
      if (!controller.signal.aborted) {
        setSnapshot((current) => ({
          ...current,
          error: error instanceof Error ? error.message : "Couldn’t load your wardrobe.",
        }));
      }
    }
  }, []);

  useEffect(() => { void refresh(); }, [pathname, refresh]);

  const hasProcessing = snapshot.garments?.some(({ queued }) => queued);
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) void refresh();
    }, 2200);
    return () => window.clearInterval(timer);
  }, [hasProcessing, refresh]);

  useEffect(() => {
    const onFocus = () => { void refresh(); };
    const updates = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("millicent-wardrobe");
    channel.current = updates;
    updates?.addEventListener("message", onFocus);
    window.addEventListener("focus", onFocus);
    return () => {
      request.current?.abort();
      updates?.close();
      channel.current = null;
      window.removeEventListener("focus", onFocus);
    };
  }, [refresh]);

  function applyChange(change: Change) {
    setSnapshot((current) => {
      if (!current.garments) return current;
      const removed = "remove" in change ? [change.remove] : change.upsert.map(({ id }) => id);
      const garments = current.garments.filter(({ id }) => !removed.includes(id));
      if ("upsert" in change) garments.push(...change.upsert);
      garments.sort((left, right) => right.createdAt.localeCompare(left.createdAt) || left.id.localeCompare(right.id));
      return { garments, error: "" };
    });
    channel.current?.postMessage("changed");
    void refresh();
  }

  return (
    <WardrobeContext.Provider value={{ ...snapshot, refresh, applyChange }}>
      {children}
    </WardrobeContext.Provider>
  );
}

export function useWardrobe() {
  const context = useContext(WardrobeContext);
  if (!context) throw new Error("WardrobeProvider is missing.");
  return context;
}
