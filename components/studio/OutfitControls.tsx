import { useRef, type FormEvent } from "react";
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
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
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
    dialog.current?.close();
    generator.generate({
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
    });
  }

  return <div className="outfit-tools" role="group" aria-label="Outfit generation" aria-busy={!!pending}>
    <button className="fashion-button outfit-generate" type="button" disabled={disabled}
      onClick={() => current ? generator.regenerate() : generator.generate({ request: settings })}>
      {current ? "Regenerate" : "Generate Outfit"}
    </button>
    <button className="fashion-button" type="button" disabled={disabled} aria-haspopup="dialog"
      onClick={() => dialog.current?.showModal()}>Options{locked ? " · 1 kept" : ""}</button>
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
      {slots.map(role => <option key={role} value={role} disabled={layers[role] === locked}>Change {labels[role]}</option>)}
      {layers.Outerwear && <option value="remove" disabled={layers.Outerwear === locked}>Remove outerwear</option>}
    </select>}
    <dialog className="fashion-advice outfit-options" ref={dialog} aria-labelledby="outfit-title">
      <form onSubmit={submit} key={JSON.stringify(settings)}>
        <h2 id="outfit-title">Outfit options</h2>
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
          <button className="fashion-button primary" type="submit" disabled={disabled}>Generate Outfit</button>
        </div>
      </form>
    </dialog>
  </div>;
}
