"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseOutfits, readOutfits, subscribeToOutfits } from "@/lib/studio/storage";

const serverSnapshot = () => "[]";

export default function useSavedOutfits() {
  const snapshot = useSyncExternalStore(subscribeToOutfits, readOutfits, serverSnapshot);
  return useMemo(() => parseOutfits(snapshot), [snapshot]);
}
