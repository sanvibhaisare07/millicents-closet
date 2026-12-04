"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { applyManualWardrobeItem, applyRecommendedOutfit, type AvatarConfiguration } from "@/lib/avatar-outfit";
import { recommendOutfits, replaceOutfitItem, type UserStylePreferences } from "@/lib/recommendations";
import { starterWardrobe, type ClothingCategory, type Occasion, type WardrobeItem } from "@/lib/wardrobe";
import { loadUploadedGarments, saveUploadedGarment, updateUploadedGarment } from "@/lib/wardrobe-storage";
import DollPodium from "./DollPodium";
import GarmentFittingStudio, { type FittedGarmentDraft } from "./GarmentFittingStudio";
import MillicentChat from "./MillicentChat";
import RetroPaintWindow, { type ClosetFilter } from "./RetroPaintWindow";

type SavedLook = { id: string; name: string; itemIds: string[]; occasion: Occasion; score: number; savedAt: string };
const STORE_KEY = "millicent-closet-v1";
const defaultAvatar: AvatarConfiguration = {
  id: "millicent",
  customizations: { skinTone: "warm", bodyShape: "classic", hairstyle: "long-waves", hairColour: "brunette", face: "smile" },
  layers: { Tops: "lace-trim-black-top", Bottoms: "wide-leg-charcoal-jeans" },
};

export default function RetroStudio() {
  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>(starterWardrobe);
  const [avatar, setAvatar] = useState<AvatarConfiguration>(defaultAvatar);
  const [occasion, setOccasion] = useState<Occasion>("casual");
  const [preferences, setPreferences] = useState<UserStylePreferences>({});
  const [savedLooks, setSavedLooks] = useState<SavedLook[]>([]);
  const [filter, setFilter] = useState<ClosetFilter>("All");
  const [rejected, setRejected] = useState<string[]>([]);
  const [lookIndex, setLookIndex] = useState(0);
  const [notice, setNotice] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [fittingFile, setFittingFile] = useState<File | null>(null);
  const [fittingCategory, setFittingCategory] = useState<ClothingCategory>("Tops");
  const uploadRef = useRef<HTMLInputElement>(null);
  const request = useMemo(() => ({ occasion, preferredColours: preferences.favoriteColours, preferredStyle: preferences.favoriteStyles?.[0], limit: 6 }), [occasion, preferences]);
  const results = useMemo(() => recommendOutfits(wardrobe, request, { ...preferences, rejectedOutfitIds: [...(preferences.rejectedOutfitIds ?? []), ...rejected] }), [wardrobe, request, preferences, rejected]);
  const recommended = results.recommendations[lookIndex] ?? results.recommendations[0];
  const currentIds = Object.values(avatar.layers).filter((id): id is string => Boolean(id));
  const isSaved = savedLooks.some((look) => look.itemIds.length === currentIds.length && look.itemIds.every((id) => currentIds.includes(id)));

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const data = JSON.parse(raw) as { savedLooks?: SavedLook[]; preferences?: UserStylePreferences; avatar?: AvatarConfiguration };
        // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate the client state from local browser storage after mount.
        setSavedLooks(data.savedLooks ?? []);
        setPreferences(data.preferences ?? {});
        setAvatar(data.avatar ?? defaultAvatar);
      }
    } catch { setNotice("Millicent could not read saved browser data, so she opened a fresh closet."); }
    setHydrated(true);
    void loadUploadedGarments().then((items) => {
      if (items.length) setWardrobe((current) => [...current.filter((item) => !item.id.startsWith("user-piece-")), ...items]);
    }).catch(() => setNotice("Your built-in closet is ready, but the browser could not open its saved photo wardrobe."));
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(STORE_KEY, JSON.stringify({ savedLooks, preferences, avatar }));
  }, [hydrated, savedLooks, preferences, avatar]);

  const tryOn = (ids: string[]) => {
    const result = applyRecommendedOutfit(avatar, ids, wardrobe);
    setAvatar(result.avatar);
    setNotice(result.warnings.join(" ") || "Outfit loaded on the doll!");
  };

  const changePiece = (category: ClothingCategory) => {
    const replacement = replaceOutfitItem(wardrobe, avatar.layers, category, request, preferences);
    if (replacement.status === "no-alternative") { setNotice(replacement.message); return false; }
    tryOn(replacement.alternatives[0].itemIds);
    return true;
  };

  const saveLook = () => {
    if (currentIds.length === 0) { setNotice("Pick a closet piece before saving a look."); return; }
    const selected = wardrobe.filter((item) => currentIds.includes(item.id));
    const score = results.recommendations.find((entry) => entry.itemIds.length === currentIds.length && entry.itemIds.every((id) => currentIds.includes(id)))?.score ?? 0;
    setSavedLooks((current) => [{ id: `${Date.now()}`, name: selected.map((item) => item.name).join(" + "), itemIds: currentIds, occasion, score, savedAt: new Date().toISOString() }, ...current]);
    setNotice("Saved to your lookbook in this browser. Ask Millicent to wear your saved look anytime.");
  };

  const selectItem = (item: WardrobeItem) => {
    const result = applyManualWardrobeItem(avatar, item);
    setAvatar(result.avatar);
    setNotice(result.warnings.join(" ") || `${item.name} is on the doll.`);
  };

  const startUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = Array.from(event.target.files ?? []).find((entry) => entry.type.startsWith("image/"));
    if (file) {
      setFittingCategory(filter === "All" ? "Tops" : filter);
      setFittingFile(file);
    }
    event.target.value = "";
  };

  const saveFittedGarment = async (draft: FittedGarmentDraft) => {
    const imageUrl = URL.createObjectURL(draft.image);
    const item: WardrobeItem = {
      id: `user-piece-${crypto.randomUUID()}`, name: draft.name, category: draft.category, subcategory: null,
      mainColour: draft.colour || null,
      colours: draft.colour ? [{ name: draft.colour, hex: "#777777", proportion: 1, family: "unknown" }] : [],
      pattern: null, style: null, material: null, fit: null, silhouette: null, seasons: null, occasions: null,
      formalityLevel: null, listingAsset: imageUrl, avatarAsset: imageUrl, avatarPlacement: draft.placement,
      available: true, metadataSource: draft.colour ? "user-entered" : "user-upload-unreviewed",
    };
    await saveUploadedGarment(item, draft.image);
    setWardrobe((current) => [...current, item]);
    setAvatar((current) => {
      const layers = { ...current.layers };
      if (item.category === "Dresses") { delete layers.Tops; delete layers.Bottoms; }
      else delete layers.Dresses;
      layers[item.category] = item.id;
      return { ...current, layers };
    });
    setFittingFile(null);
    setNotice(`${item.name} was background-cleaned, fitted, and saved to this browser’s wardrobe.`);
  };

  const editWardrobeItem = (itemId: string, changes: Partial<WardrobeItem>) => {
    const existing = wardrobe.find((item) => item.id === itemId);
    if (existing) void updateUploadedGarment({ ...existing, ...changes }).catch(() => setNotice("Updated this piece for now, but its details could not be saved by this browser."));
    setWardrobe((current) => current.map((item) => item.id === itemId ? { ...item, ...changes } : item));
  };

  const stepLook = (direction: -1 | 1) => {
    if (results.recommendations.length < 2) { setNotice("Your current closet makes one distinct complete look. Add more avatar-ready pieces to unlock more outfit choices."); return; }
    const next = (lookIndex + direction + results.recommendations.length) % results.recommendations.length;
    setLookIndex(next);
    tryOn(results.recommendations[next].itemIds);
  };
  const navBack = () => stepLook(-1);
  const navNext = () => stepLook(1);
  const navEnd = () => { setAvatar((current) => ({ ...current, layers: {} })); setNotice("Outfit cleared. Your doll and saved looks are still here."); };

  const answerStylist = (prompt: string) => {
    const query = prompt.toLowerCase();
    if (/wear.*saved|saved.*look/.test(query)) {
      if (!savedLooks[0]) return "Your lookbook is empty so far. Save the current outfit with the little heart by the podium.";
      tryOn(savedLooks[0].itemIds);
      return `Your latest saved look, ${savedLooks[0].name}, is back on the doll!`;
    }
    if (/change|swap|replace/.test(query) && /top|shirt|blouse/.test(query)) return changePiece("Tops") ? "I kept the rest of your look and switched its top." : "I couldn't find another avatar-ready top in your closet yet.";
    if (/change|swap|replace/.test(query) && /bottom|pants|jeans|skirt/.test(query)) return changePiece("Bottoms") ? "I kept your other pieces and changed the bottom." : "There isn’t another avatar-ready bottom in the closet yet.";
    if (/not my style|don't like|reject/.test(query) && recommended) {
      setRejected((current) => [...new Set([...current, recommended.id])]);
      setPreferences((current) => ({ ...current, rejectedOutfitIds: [...new Set([...(current.rejectedOutfitIds ?? []), recommended.id])] }));
      return "Got it, doll! I’ll skip that exact combination in this browser and keep your closet details.";
    }
    if (/formal|party|college|vacation|date/.test(query)) {
      const nextOccasion = (query.match(/formal|party|college|vacation|date/)?.[0] ?? "casual") as Occasion;
      setOccasion(nextOccasion);
      setLookIndex(0);
      return `Switching the occasion to ${nextOccasion}. I’ll rank the clothes you own for that plan.`;
    }
    if (/why|work|match|cute|idea|style/.test(query) && recommended) return `${recommended.explanation} That’s a ${recommended.score}% match based on the details recorded for your real wardrobe pieces.`;
    return recommended ? `I’m styling with ${recommended.items.map((item) => item.name).join(" and ")}. Ask me to change the top or bottoms, or tell me an occasion.` : "Add a top and a bottom (or a dress) with a doll-ready layer and I can make a look from your closet.";
  };

  return <main className="retro-desktop">
    <div className="desktop-sparkles" aria-hidden="true"><span>♡</span><span>☆</span><span>✦</span><span>☁</span><span>✧</span></div>
    <div className="studio-layout">
      <RetroPaintWindow items={wardrobe} selectedIds={currentIds} filter={filter} onFilter={setFilter} onSelect={selectItem} onUpload={() => uploadRef.current?.click()} onUpdate={editWardrobeItem} onBack={navBack} onNext={navNext} onEnd={navEnd}/>
      <DollPodium wardrobe={wardrobe} avatar={avatar} saved={isSaved} onSave={saveLook}/>
      <MillicentChat recommendation={recommended} onAsk={answerStylist}/>
    </div>
    {notice && <div className="retro-toast" role="status"><span>♡</span>{notice}<button onClick={() => setNotice("")} aria-label="Dismiss message">×</button></div>}
    <input ref={uploadRef} className="retro-hidden-upload" type="file" accept="image/*" onChange={startUpload} aria-label="Upload clothing to your wardrobe"/>
    {fittingFile && <GarmentFittingStudio key={fittingFile.name + fittingFile.lastModified} file={fittingFile} initialCategory={fittingCategory} onCancel={() => setFittingFile(null)} onSave={saveFittedGarment}/>}
  </main>;
}
