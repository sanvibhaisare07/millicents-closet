import { garmentCategories, type SavedOutfit } from "./outfits";

const storageKey = "millicent-studio-outfits-v1";
const storageEvent = "millicent-studio-outfits";

export function readOutfits() {
  try {
    return localStorage.getItem(storageKey) ?? "[]";
  } catch {
    return "[]";
  }
}

export function subscribeToOutfits(update: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) update();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(storageEvent, update);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(storageEvent, update);
  };
}

export function parseOutfits(raw: string): SavedOutfit[] {
  try {
    const records: unknown = JSON.parse(raw);
    if (!Array.isArray(records)) return [];
    return records.filter((entry): entry is SavedOutfit =>
      entry && typeof entry.id === "string" && typeof entry.savedAt === "string" &&
      Number.isFinite(Date.parse(entry.savedAt)) && entry.layers &&
      typeof entry.layers === "object" && !Array.isArray(entry.layers) &&
      Object.entries(entry.layers).every(([category, id]) =>
        garmentCategories.some((allowed) => allowed === category) && typeof id === "string",
      ),
    );
  } catch {
    return [];
  }
}

export function saveOutfit(outfit: SavedOutfit) {
  const current = parseOutfits(localStorage.getItem(storageKey) ?? "[]");
  localStorage.setItem(storageKey, JSON.stringify([outfit, ...current]));
  window.dispatchEvent(new Event(storageEvent));
}
