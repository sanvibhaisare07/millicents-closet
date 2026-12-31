"use client";

import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import filterIcon from "@/assets/millicents-closet-assets/icons/reference-crops/filter.png";
import noneIcon from "@/assets/millicents-closet-assets/icons/reference-crops/none.png";
import refreshIcon from "@/assets/millicents-closet-assets/icons/reference-crops/refresh.png";
import searchIcon from "@/assets/millicents-closet-assets/icons/reference-crops/search.png";
import avatar from "@/lib/fitting/avatar.json";
import { underlayerClip } from "@/lib/fitting/contract";
import { useFitControls } from "./FitControls";
import OutfitControls from "./OutfitControls";
import useStudioGeneration from "./useStudioGeneration";
import Advice from "./Advice";
import GarmentCard from "./GarmentCard";
import GarmentFilters, { type GarmentFilter } from "./GarmentFilters";
import Stage from "./Stage";
import useFitting from "./useFitting";
import useSavedOutfits from "./useSavedOutfits";
import { useWardrobe } from "./WardrobeProvider";
import { studioFixtures, studioGarments } from "@/lib/studio/fixtures";
import { availableLayers, filterGarments, garmentCategories, removeGarment, selectGarment, type GarmentCategory, type SelectedGarmentLayers } from "@/lib/studio/outfits";
import { saveOutfit } from "@/lib/studio/storage";

const zoomLevels = [0.78, 0.89, 1, 1.11, 1.22];
const defaultZoom = 2;

export default function Studio() {
  const restoreId = useSearchParams().get("outfit");
  const saved = useSavedOutfits();
  const restored = saved.find((outfit) => outfit.id === restoreId);

  return <DressingRoom key={restored?.id ?? "new"} initialLayers={restored?.layers ?? {}} />;
}

function StudioPopup({ id, label, icon, open, setOpen, children }: {
  id: string;
  label: string;
  icon: ReactNode;
  open: boolean;
  setOpen: (open: boolean) => void;
  children: ReactNode;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <div className="studio-popup" onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (open && event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} className="fashion-button studio-icon-button" type="button"
        aria-label={label} title={label} aria-controls={id} aria-expanded={open}
        onClick={() => setOpen(!open)}>
        {icon}
        {id === "studio-remove-menu" && "None"}
      </button>
      <div id={id} className="studio-popup-panel" hidden={!open}>{children}</div>
    </div>
  );
}

function DressingRoom({ initialLayers }: { initialLayers: SelectedGarmentLayers }) {
  const [selection, selectLayers] = useState(initialLayers);
  const [samples, setSamples] = useState(() => Object.values(initialLayers).some((id) => studioGarments.has(id)));
  const [category, setCategory] = useState<GarmentFilter>("All");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [zoom, setZoom] = useState(defaultZoom);
  const [popup, setPopup] = useState<"filter" | "none" | null>(null);
  const [selectedOnly, setSelectedOnly] = useState(false);
  const { garments: wardrobe, error, refresh } = useWardrobe();
  const generator = useStudioGeneration(wardrobe, selectLayers, setStatus);
  const setLayers = generator.manual;
  const current = generator.current;
  const source = samples ? studioFixtures : (wardrobe ?? []).filter((garment) => garment.category !== null);
  const byId = samples ? studioGarments : new Map(source.map((garment) => [garment.id, garment]));
  const layers = availableLayers(selection, byId);
  const garments = filterGarments(source, category, query).filter((garment) =>
    !selectedOnly || (garment.category && layers[garment.category] === garment.id));
  const selected = garmentCategories.filter((slot) => layers[slot]);
  const removable = category === "All" ? selected : selected.filter((slot) => slot === category);
  const missing = (samples || wardrobe) && Object.keys(selection).length !== selected.length;
  const selectedGarment = (id?: string) => !samples && id ? wardrobe?.find(item => item.id === id) : undefined;
  const fittings = [
    useFitting(selectedGarment(layers.Tops), generator.fits),
    useFitting(selectedGarment(layers.Bottoms), generator.fits),
    useFitting(selectedGarment(layers.Dresses), generator.fits),
    useFitting(selectedGarment(layers.Outerwear), generator.fits),
  ];
  const fit = useFitControls(fittings, Boolean(layers.Tops && layers.Bottoms), popup === "filter");
  const fitting = fittings.find(item => item.result?.status === "failed") ??
    fittings.find(item => item.id && item.result?.status !== "ready");
  const result = fitting?.result;
  const warnings = fittings.flatMap(({ result }) => {
    const data = result?.result as { validation?: { quality?: { review?: string[] } } } | undefined;
    const issues = data?.validation?.quality?.review;
    return Array.isArray(issues) ? issues.filter(item => typeof item === "string") : [];
  });
  let fittingNotice = "";
  if (fitting) {
    if (!result || result.status === "idle") fittingNotice = "Checking fitted preview…";
    else if (result.status === "queued") fittingNotice = "Fitting queued…";
    else if (result.status === "fitting") fittingNotice = "Fitting this garment…";
    else if (result.status !== "ready") {
      const name = fitting.id && selectedGarment(fitting.id)?.name;
      fittingNotice = [name, result.message || "Fitted preview unavailable.",
        result.needsInputChange ? "Update the photo or garment details in Wardrobe to try again." : ""].filter(Boolean).join(" · ");
    }
  } else if (warnings.length) {
    fittingNotice = "Please check the fit for " + [...new Set(warnings)].slice(0, 2).join(" and ") + ".";
  } else if (selected.length && samples) {
    fittingNotice = "Sample garments are available for outfit planning.";
  }

  function persist() {
    try {
      saveOutfit({ id: crypto.randomUUID(), savedAt: new Date().toISOString(), layers });
      setStatus("Outfit saved to Lookbook.");
    } catch {
      setStatus("This browser couldn’t save the outfit.");
    }
  }

  function remove(slot: GarmentCategory) {
    setLayers(removeGarment(layers, slot));
    setStatus(slot + " selection removed.");
    setPopup(null);
  }

  function switchCollection(next: boolean) {
    setSamples(next);
    setLayers({});
    setSelectedOnly(false);
    setCategory("All");
    setQuery("");
    setStatus(next ? "Showing sample garments." : "Showing your wardrobe.");
    setPopup(null);
  }

  return (
    <div className="fashion-studio">
      <Stage layers={layers} tuck={fit.mode} zoom={zoomLevels[zoom]} onReset={() => { setLayers({}); setStatus("Outfit reset."); }}
        onFittingError={asset => fittings.find(item => item.result?.asset === asset)?.reportRenderFailure(asset)}
        resolveFitting={(id) => {
          const layer = fittings.find(item => item.id === id)?.result;
          return layer?.status === "ready" && layer.asset ?
            { src: layer.asset, x: 0, y: 0, width: avatar.width, height: avatar.height,
              adjustment: fit.adjustment(id), fitting: layer.result, underlayerClip: underlayerClip(layer.result) } : undefined;
        }} />
      <section className="fashion-dressing" aria-label="Create a look">
        <div className={samples ? "studio-workspace" : "studio-workspace with-generator"}>
          <div className="studio-styling-actions">
            <button type="button" className="fashion-button primary"
              onClick={() => { setLayers(removeGarment(layers, "Dresses")); setCategory("Tops"); setStatus(""); }}>
              Dress in Separates
            </button>
            <Advice explanation={current && [current.summary, current.looks[current.index].explanation].filter(Boolean).join(". ")} />
          </div>
          {!samples && <OutfitControls generator={generator} wardrobe={wardrobe} layers={layers} />}
          <GarmentFilters filter={category} onFilter={(next) => { setCategory(next); setPopup(null); }}
            query={query} onQuery={setQuery}
            categoryAction={removable.length > 1 ? (
              <StudioPopup id="studio-remove-menu" label="None" open={popup === "none"}
                setOpen={(open) => setPopup(open ? "none" : null)}
                icon={<Image src={noneIcon} alt="" width={18} height={18} />}>
                {removable.map((slot) => (
                  <button type="button" key={slot} onClick={() => remove(slot)}>
                    Remove {slot.toLowerCase()}
                  </button>
                ))}
              </StudioPopup>
            ) : (
              <button type="button" className="fashion-button studio-icon-button" disabled={!removable.length}
                onClick={() => remove(removable[0])} title={removable.length ? "Remove selected " + removable[0].toLowerCase() : "No garment selected"}>
                <Image src={noneIcon} alt="" width={18} height={18} />None
              </button>
            )}
            searchIcon={<Image src={searchIcon} alt="" width={22} height={22} />}
            searchAction={<StudioPopup id="studio-filter-menu" label="Filter garments" open={popup === "filter"}
              setOpen={(open) => { fit.dismiss(); setPopup(open ? "filter" : null); }}
              icon={<Image src={filterIcon} alt="" width={24} height={24} />}>
              <label><input type="checkbox" checked={selectedOnly} onChange={(event) => setSelectedOnly(event.target.checked)} />
                Selected garments only
              </label>
              <fieldset>
                <legend>Collection</legend>
                <label><input type="radio" name="studio-collection" checked={!samples} onChange={() => switchCollection(false)} />Your wardrobe</label>
                <label><input type="radio" name="studio-collection" checked={samples} onChange={() => switchCollection(true)} />Sample garments</label>
              </fieldset>
              {fit.panel(selected.flatMap(slot => {
                const garment = selectedGarment(layers[slot]);
                return garment ? [garment] : [];
              }))}
            </StudioPopup>}
          />
          <div className="fashion-scroll studio-scroll" tabIndex={0} role="region"
            aria-label={samples ? "Sample garments" : "Your garments"}>
            {garments.length ? (
              <ul className="fashion-grid studio-grid">
                {garments.map((garment) => (
                  <li key={garment.id}>
                    <GarmentCard garment={garment} selected={!!garment.category && layers[garment.category] === garment.id}
                      compact onSelect={() => { setLayers(selectGarment(layers, garment, layers.Dresses ? byId.get(layers.Dresses) : undefined)); setStatus(""); }} />
                  </li>
                ))}
              </ul>
            ) : !samples && error ? (
              <div className="studio-empty">
                <p role="alert">{error}</p>
                <button type="button" className="fashion-button" onClick={() => void refresh()}>Retry</button>
              </div>
            ) : (
              <p className="studio-empty" role="status">
                {!samples && !wardrobe ? "Loading wardrobe…" :
                  !source.length ? "Categorized garments will appear here." :
                    selectedOnly ? "No selected garments match these filters." : "No garments match these filters."}
              </p>
            )}
          </div>
        </div>
        <div className="studio-footer">
          <button type="button" className="fashion-button fashion-save" disabled={selected.length === 0}
            onClick={persist} title="Save the selected garments to Lookbook">
            Save Outfit <span aria-hidden="true">♡</span>
          </button>
          <div className="studio-notice" role="status">
            {generator.pending || status || fittingNotice || (missing ? "Some saved garments are unavailable in their original categories." : "")}
            {fitting && result?.status === "failed" && !result.needsInputChange && <button type="button" onClick={fitting.retry}>Retry fitting</button>}
          </div>
          <div className="studio-view-controls" role="group" aria-label="Avatar zoom">
            <button type="button" className="fashion-button studio-icon-button" aria-label="Reset zoom" title="Reset zoom"
              onClick={() => setZoom(defaultZoom)}>
              <Image src={refreshIcon} alt="" width={24} height={24} />
            </button>
            <div className="studio-zoom">
              <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom === 0}
                onClick={() => setZoom((level) => Math.max(0, level - 1))}>−</button>
              <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom === zoomLevels.length - 1}
                onClick={() => setZoom((level) => Math.min(zoomLevels.length - 1, level + 1))}>+</button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
