"use client";

import { useState, useSyncExternalStore } from "react";
import { adjustmentKey, controls, fields, fitContext, readAdjustment,
  type Adjustment, type WearingMode } from "@/lib/studio/adjustments";
import type { FittingStatus } from "@/lib/fitting/contract";

const change = "millicent-fit-change";

function subscribe(refresh: () => void) {
  window.addEventListener("storage", refresh);
  window.addEventListener(change, refresh);
  return () => {
    window.removeEventListener("storage", refresh);
    window.removeEventListener(change, refresh);
  };
}

function read(key?: string) {
  try { return key ? localStorage.getItem(key) : null; } catch { return null; }
}

export function useFitControls(records: { id?: string; result?: FittingStatus }[], pair: boolean, open: boolean) {
  const context = fitContext(records);
  const [draft, setDraft] = useState<{ key: string; value: Adjustment }>();
  const [notice, setNotice] = useState("");
  const snapshot = useSyncExternalStore(subscribe, () => {
    if (!context) return "";
    const stored = pair && read(context);
    const mode = stored === "tucked" || stored === "untucked" || stored === "front" ? stored : "auto";
    return JSON.stringify([mode, ...records.map(({ id }) => id && read(adjustmentKey(context, id, mode)))]);
  }, () => "");
  const [mode, ...saved] = (snapshot ? JSON.parse(snapshot) : ["auto"]) as [WearingMode, ...string[]];

  function adjustment(id: string) {
    if (!context) return;
    if (open && draft?.key === adjustmentKey(context, id, mode)) return draft.value;
    return readAdjustment(saved[records.findIndex(record => record.id === id)]);
  }

  function store(key: string, value?: string) {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
      setDraft(undefined);
      window.dispatchEvent(new Event(change));
      setNotice(value ? "Saved in this browser." : "Automatic fit restored.");
    } catch {
      setNotice("Couldn’t save this fit in your browser.");
    }
  }

  function panel(items: { id: string; name: string }[]) {
    if (!context || !items.length) return null;
    return <fieldset className="studio-fit">
      <legend>Fit this outfit</legend>
      {pair && <label>Top
        <select value={mode} onChange={event => store(context, event.target.value)}>
          <option value="auto">Automatic</option>
          <option value="untucked">Untucked</option>
          <option value="front">Front tuck</option>
          <option value="tucked">Fully tucked</option>
        </select>
      </label>}
      {items.map(({ id, name }) => {
        const key = adjustmentKey(context, id, mode);
        const value = adjustment(id)!;
        return <details key={key}>
          <summary>{name}</summary>
          {fields.map(field => {
            if (field === "rise") {
              const fit = records.find(record => record.id === id)?.result?.result;
              if (!fit || typeof fit !== "object" || !("composition" in fit) ||
                  !fit.composition || typeof fit.composition !== "object" || !("waistEdge" in fit.composition)) return null;
            }
            const [label, min, max] = controls[field];
            return <label key={field}>{label}
              <input type="range" min={min} max={max} value={value[field]} onChange={event => {
                setNotice("");
                setDraft({ key, value: { ...value, [field]: Number(event.target.value) } });
              }} />
              <output>{value[field]}</output>
            </label>;
          })}
          <button type="button" onClick={() => store(key, JSON.stringify(value))}>Save fit</button>
          <button type="button" onClick={() => store(key)}>Reset fit</button>
        </details>;
      })}
      <span role="status">{notice}</span>
    </fieldset>;
  }

  return { mode, adjustment, panel, dismiss: () => { setDraft(undefined); setNotice(""); } };
}
