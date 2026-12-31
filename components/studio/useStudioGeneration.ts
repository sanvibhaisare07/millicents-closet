import { useLayoutEffect, useRef, useState } from "react";
import { styleProfileStore } from "@/lib/styling/profile";
import type { GarmentCategory, SelectedGarmentLayers } from "@/lib/studio/outfits";
import { prepareLook, type PreparedFits } from "@/lib/studio/prepare-look";
import type { WardrobeGarment } from "@/lib/studio/wardrobe-contract";
import type { StudioLook, StudioRequest, StudioResponse } from "@/lib/wardrobe-server/studio-outfits";

type Session = { summary?: string; looks: StudioLook[]; index: number; request: StudioRequest; revision: string; profile: string };
type Action = { summary?: string; request: StudioRequest } | { direction: 1 | -1 };

export default function useStudioGeneration(wardrobe: WardrobeGarment[] | null,
  select: (layers: SelectedGarmentLayers) => void, notice: (message: string) => void) {
  const [fits, setFits] = useState<PreparedFits>(new Map());
  const [session, setSession] = useState<Session>();
  const [pending, setPending] = useState<"Generating outfits…" | "Loading fitted garments…" | "">("");
  const [settings, setSettings] = useState<StudioRequest["request"]>({});
  const active = useRef<AbortController | null>(null);
  const revision = JSON.stringify(wardrobe?.map(g => [g.id, g.updatedAt]));
  const current = session?.revision === revision ? session : undefined;

  // Wardrobe refreshes with identical data (such as window focus) keep the current suggestions.
  useLayoutEffect(() => () => { active.current?.abort(); }, [revision]);

  function manual(next: SelectedGarmentLayers) {
    active.current?.abort();
    active.current = null;
    setPending("");
    setSession(undefined);
    setFits(previous => new Map([...previous].filter(([id]) => Object.values(next).includes(id))));
    select(next);
  }

  async function apply(action: Action) {
    if (active.current || !wardrobe) return;
    if (!wardrobe.length) return notice("Add garments in Wardrobe before generating an outfit.");
    const controller = new AbortController();
    active.current = controller;
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(45000)]);
    notice("");
    try {
      let profile;
      try { profile = styleProfileStore().read(); }
      catch { throw Error("Couldn’t read your style preferences. Check browser storage and profile settings."); }
      const fingerprint = JSON.stringify(profile);
      let request: StudioRequest, looks: StudioLook[], start = 0;
      if ("direction" in action) {
        if (!current) return;
        if (current.profile !== fingerprint) throw Error("Your preferences changed. Regenerate to use them.");
        request = current.request;
        looks = current.looks;
        start = current.index + action.direction;
      } else {
        request = action.request;
        setPending("Generating outfits…");
        const response = await fetch("/api/outfits", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...request, profile }), signal,
        });
        const body: { data?: StudioResponse; error?: string } = await response.json().catch(() => ({}));
        signal.throwIfAborted();
        if (!response.ok || !body.data) throw Error(body.error || "Couldn’t generate outfits. Try again.");
        if (!body.data.looks.length) throw Error(body.data.message);
        looks = body.data.looks;
      }
      setPending("Loading fitted garments…");
      const ready = await prepareLook(looks, start, "direction" in action ? action.direction : 1, wardrobe, signal);
      signal.throwIfAborted();
      if (active.current !== controller) return;
      // One React commit replaces the entire selection and its matching ready fits.
      setFits(ready.fits);
      setSession({ summary: "direction" in action ? current?.summary : action.summary, looks: ready.looks, index: ready.index, revision, request, profile: fingerprint });
      setSettings(request.request);
      select(ready.selection);
      notice(ready.looks.length < looks.length ? "Skipped an unavailable fitted image." : "");
    } catch (error) {
      if (!controller.signal.aborted) notice(signal.aborted ? "Outfit loading timed out. Try again." :
        error instanceof Error && !(error instanceof TypeError) ? error.message : "Couldn’t reach the outfit service. Try again.");
    } finally {
      if (active.current === controller) {
        active.current = null;
        setPending("");
      }
    }
  }

  const regenerate = () => {
    if (!current) return;
    const skipSignatures = [...new Set([...(current.request.skipSignatures ?? []),
      ...current.looks.map(l => l.signature)])].slice(-100);
    void apply({ summary: current.summary, request: { ...current.request, skipSignatures } });
  };
  const change = (selected: SelectedGarmentLayers, role: GarmentCategory | "remove") => {
    void apply({ request: { request: settings, selected, ...(role === "remove" ?
      { replace: "Outerwear", removeOuterwear: true } : { replace: role }) } });
  };
  return { current, fits, pending, settings, manual, regenerate, change,
    generate: (request: StudioRequest, summary?: string) => void apply({ request, summary }),
    browse: (direction: 1 | -1) => void apply({ direction }) };
}
