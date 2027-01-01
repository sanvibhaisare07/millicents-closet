import { useRef, useState, type FormEvent } from "react";
import { browserClock } from "@/lib/styling/language/context";
import { advanced, canSuggest, hybrid, preview } from "@/lib/styling/language/hybrid";
import { localProvider } from "@/lib/styling/language/provider";
import { styleProfileStore } from "@/lib/styling/profile";
import type { StudioRequest } from "@/lib/wardrobe-server/studio-outfits";
import { occasions } from "@/lib/styling/occasion";
import { aesthetics } from "@/lib/styling/proportion";
import { garmentCategories, type GarmentCategory, type SelectedGarmentLayers } from "@/lib/studio/outfits";
import type { WardrobeGarment } from "@/lib/studio/wardrobe-contract";
import type useStudioGeneration from "./useStudioGeneration";

const labels = { Tops: "top", Bottoms: "bottom", Dresses: "one-piece", Outerwear: "outerwear" };
const title = (s: string) => s === "y2k" ? "Y2K" : s[0].toUpperCase() + s.slice(1).replace(/[A-Z]/g, c => " " + c.toLowerCase());

export default function OutfitControls({ generator, wardrobe, layers }: {
  generator: ReturnType<typeof useStudioGeneration>;
  wardrobe: WardrobeGarment[] | null;
  layers: SelectedGarmentLayers;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const { settings, current, pending } = generator;
  const locked = settings?.constraints?.requiredIds?.[0];
  const slots = garmentCategories.filter(role => layers[role]);
  const complete = layers.Dresses || (layers.Tops && layers.Bottoms);
  const disabled = !!pending || !wardrobe;
  const constraints = settings?.constraints;
  const names = (wardrobe ?? []).filter(g => g.category);
  const [feedback, setFeedback] = useState("");
  async function read(element: HTMLFormElement, signal?: AbortSignal): Promise<{ options?: StudioRequest; message: string; review?: boolean }> {
    const form = new FormData(element);
    const temperature = form.get("temperature");
    const occasion = String(form.get("occasion") || "");
    const aesthetic = aesthetics.find(name => name === form.get("aesthetic"));
    const required = String(form.get("required") || "");
    const excludedSubtypes = [];
    if (form.has("noSkirts")) excludedSubtypes.push("skirt");
    if (form.has("noShorts")) excludedSubtypes.push("shorts");
    const excludedCategories: GarmentCategory[] = [];
    if (form.has("noDresses")) excludedCategories.push("Dresses");
    if (form.has("noOuterwear")) excludedCategories.push("Outerwear");
    const manual: StudioRequest = {
      ...(form.has("keep") ? { selected: layers } : {}),
      request: {
        ...(occasion && { occasion }),
        ...(aesthetic && { aesthetics: [aesthetic] }),
        ...(temperature && { weather: { temperatureC: Number(temperature) } }),
        constraints: {
          excludedCategories,
          excludedSubtypes,
          ...(form.has("noCrops") && { noCrops: true }),
          ...(required && { requiredIds: [required] }),
        },
      },
    };
    const text = String(form.get("description") ?? "").trim();
    if (!text) return { options: manual, message: "" };
    try {
      const context = {
        wardrobe: wardrobe ?? [], layers, manual: manual.request, keepAll: form.has("keep"),
        clock: browserClock(), profile: styleProfileStore().read(),
      };
      const interpretation = signal
        ? await hybrid(text, context, localProvider, signal)
        : advanced(text, context);
      if (!signal && interpretation.intent === "unsupported" && canSuggest(text))
        return { message: "Choose Generate Outfit to check this style. You can review a suggestion before changing the outfit." };
      if (interpretation.clarification) return { message: interpretation.clarification };
      if (interpretation.intent === "explain") return {
        message: current?.looks[current.index].explanation ?? "Generate an outfit first to see the reasoning behind it."
      };
      return { options: interpretation.options, message: preview(interpretation, wardrobe ?? []),
        review: interpretation.source === "model" };
    } catch {
      return { message: "Check your style preferences and browser storage." };
    }
  }

  const active = useRef<AbortController | null>(null);
  const approved = useRef("");
  const [checking, setChecking] = useState(false);
  function cancel() {
    active.current?.abort();
    active.current = null;
    approved.current = "";
    setChecking(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current) return;
    const element = event.currentTarget;
    const controller = new AbortController();
    active.current = controller;
    setChecking(true);
    const { options, message, review } = await read(element, controller.signal);
    if (controller.signal.aborted) return;
    active.current = null;
    setChecking(false);
    if (!dialog.current?.open || !element.isConnected) return;
    if (!options) return setFeedback(message);
    if (review && approved.current !== message) {
      approved.current = message;
      return setFeedback(message + ". Does that sound right? Generate again to use this suggestion, or choose an aesthetic.");
    }
    setFeedback("");
    dialog.current?.close();
    const input = element.elements.namedItem("description");
    if (input instanceof HTMLInputElement) input.value = "";
    generator.generate(options, message);
  }

  return <div className="outfit-tools" role="group" aria-label="Outfit generation" aria-busy={!!pending}>
    <button className="fashion-button outfit-generate" type="button" disabled={disabled}
      onClick={() => current ? generator.regenerate() : generator.generate({ request: settings })}>
      {current ? "Regenerate" : "Generate Outfit"}
    </button>
    <button className="fashion-button" type="button" disabled={disabled} aria-haspopup="dialog"
      onClick={() => {
        setFeedback(current?.summary ?? "");
        dialog.current?.showModal();
      }}>Options{locked ? " · " + constraints?.requiredIds?.length + " kept" : ""}</button>
    {current && <div className="outfit-pager">
      <button aria-label="Previous Outfit" title="Previous Outfit" disabled={disabled || current.index === 0}
        onClick={() => generator.browse(-1)}>‹</button>
      <span aria-live="polite">{current.index + 1} of {current.looks.length}</span>
      <button aria-label="Next Outfit" title="Next Outfit" disabled={disabled || current.index + 1 >= current.looks.length}
        onClick={() => generator.browse(1)}>›</button>
    </div>}
    {complete && <select aria-label="Change a garment" value="" disabled={disabled}
      onChange={e => generator.change(layers, e.target.value as GarmentCategory | "remove")}>
      <option disabled value="">Change…</option>
      {slots.map(role => <option key={role} value={role} disabled={constraints?.requiredIds?.includes(layers[role]!)}>Change {labels[role]}</option>)}
      {layers.Outerwear && <option value="remove" disabled={constraints?.requiredIds?.includes(layers.Outerwear)}>Remove outerwear</option>}
    </select>}
    <dialog className="fashion-advice outfit-options" ref={dialog} onClose={cancel} aria-labelledby="outfit-title">
      <form onSubmit={submit} onChange={event => {
        cancel();
        void read(event.currentTarget).then(result => setFeedback(result.message));
      }}
        key={JSON.stringify([settings, current?.summary])}>
        <h2 id="outfit-title">Outfit options</h2>
        <label className="wide">Styling request
          <input type="text" name="description" maxLength={400} autoComplete="off"
            placeholder="Describe what you'd like to wear..."/>
          <small role="status">{feedback}</small>
        </label>
        <label>Occasion
          <select name="occasion" defaultValue={typeof settings?.occasion === "string" ? settings.occasion : ""}>
            <option value="">Any occasion</option>
            {Object.keys(occasions).map(key => <option key={key} value={key}>{title(key)}</option>)}
          </select>
        </label>
        <label>Aesthetic
          <select name="aesthetic" defaultValue={settings?.aesthetics?.[0] ?? ""}>
            <option value="">Any aesthetic</option>
            {aesthetics.map(key => <option key={key} value={key}>{title(key)}</option>)}
          </select>
        </label>
        <label>Temperature (°C)
          <input type="number" name="temperature" step="any" placeholder="Optional" defaultValue={settings?.weather?.temperatureC}/>
        </label>
        <label className="wide">Style around
          <select name="required" defaultValue={locked ?? ""}>
            <option value="">Any garment</option>
            {locked && !names.some(g => g.id === locked) && <option value={locked}>Unavailable garment</option>}
            {garmentCategories.map(role => <optgroup key={role} label={role}>
              {names.filter(g => g.category === role).map(g => <option key={g.id} value={g.id}>
                {g.name}{layers[role] === g.id ? " · worn" : ""}
              </option>)}
            </optgroup>)}
          </select>
        </label>
        <fieldset className="wide">
          <legend>For this outfit</legend>
          <label><input name="noSkirts" type="checkbox" defaultChecked={constraints?.excludedSubtypes?.includes("skirt")}/> No skirts</label>
          <label><input name="noShorts" type="checkbox" defaultChecked={constraints?.excludedSubtypes?.includes("shorts")}/> No shorts</label>
          <label><input name="noDresses" type="checkbox" defaultChecked={constraints?.excludedCategories?.includes("Dresses")}/> No dresses</label>
          <label><input name="noCrops" type="checkbox" defaultChecked={constraints?.noCrops}/> No crop tops</label>
          <label><input name="noOuterwear" type="checkbox" defaultChecked={constraints?.excludedCategories?.includes("Outerwear")}/> No outerwear</label>
          {!!slots.length && <label className="wide"><input name="keep" type="checkbox"/> Keep all pieces on the doll</label>}
        </fieldset>
        <div className="wide">
          <button type="button" className="fashion-button" onClick={e => {
            e.currentTarget.form?.reset();
            dialog.current?.close();
          }}>Cancel</button>
          <button className="fashion-button primary" type="submit" disabled={disabled || checking}>{checking ? "Checking…" : "Generate Outfit"}</button>
        </div>
      </form>
    </dialog>
  </div>;
}
