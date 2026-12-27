"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import CategorySelect from "./CategorySelect";
import WardrobeDialog from "./WardrobeDialog";
import { deleteGarment, queueGarment, updateGarment } from "@/lib/studio/wardrobe-client";
import { processingLabel, tagFields, textFields, type TagField, type TextField, type WardrobeGarment } from "@/lib/studio/wardrobe-contract";

export default function GarmentDetails({ garment, onClose, onSaved, onDeleted, onQueued }: {
  garment: WardrobeGarment;
  onClose: () => void;
  onSaved: (garment: WardrobeGarment) => void;
  onDeleted: (id: string) => void;
  onQueued: (garment: WardrobeGarment) => void;
}) {
  const [initial] = useState(garment);
  const [category, setCategory] = useState<string>(initial.category ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [replaceManual, setReplaceManual] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || confirmDelete) return;
    const fields = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {};
    const name = String(fields.get("name") ?? "").trim();
    if (name !== initial.name) payload.name = name;
    if ((category || null) !== initial.category || (category && garment.processingStatus === "needs_review")) {
      payload.category = category || null;
    }
    for (const field of Object.keys(textFields) as TextField[]) {
      const value = String(fields.get(field) ?? "").trim();
      if (value !== (initial.metadata[field] ?? "")) payload[field] = value;
    }
    for (const field of Object.keys(tagFields) as TagField[]) {
      const value = String(fields.get(field) ?? "").split(",").map((tag) => tag.trim()).filter(Boolean);
      if (value.join(",") !== (initial.metadata[field] ?? []).join(",")) payload[field] = value;
    }
    setError("");
    setPending(true);
    try {
      onSaved(await updateGarment(garment.id, payload));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t save the garment.");
    } finally {
      setPending(false);
    }
  }

  async function remove() {
    setError("");
    setPending(true);
    try {
      await deleteGarment(garment.id);
      onDeleted(garment.id);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t delete the garment.");
    } finally {
      setPending(false);
    }
  }

  async function processPhoto(recognitionOnly = false) {
    setError("");
    setPending(true);
    try {
      await queueGarment(garment.id, !recognitionOnly && replaceManual, recognitionOnly);
      onQueued({ ...garment, processingStatus: "pending", processingError: undefined, queued: true });
      setReplaceManual(false);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Couldn’t queue the garment.");
    } finally {
      setPending(false);
    }
  }

  function textInput(field: TextField) {
    return <label key={field}>{textFields[field]}<input name={field} maxLength={120} defaultValue={initial.metadata[field]} /></label>;
  }

  const analysis = garment.analysis;
  const prediction = analysis?.prediction;
  return (
    <WardrobeDialog title={garment.name} busy={pending} onClose={onClose}>
      <Image src={garment.metadata.processedImage ?? garment.metadata.originalImage} alt={garment.name} width={320} height={240}
        className="wardrobe-detail-photo" unoptimized />
      {garment.metadata.processedImage && (
        <a href={garment.metadata.originalImage} target="_blank" rel="noreferrer" className="fashion-button">View original photo</a>
      )}
      <p role="status">{processingLabel(garment)}</p>
      {garment.processingError && <p role="alert">{garment.processingError}</p>}
      {prediction?.reviewReason && <p>{prediction.reviewReason}</p>}
      {garment.processingStatus === "needs_review" && prediction?.category &&
        <p>Model suggestion: {prediction.subcategory ?? prediction.category}.</p>}
      {!!analysis?.palette?.length && <ul className="wardrobe-palette" aria-label="Estimated photographed colours">
        {analysis.palette.map((colour) => (
          <li key={colour.hex} title={colour.family ? `${colour.family} colour family` : undefined}>
            <span style={{ backgroundColor: colour.hex }} aria-hidden="true" />
            {colour.name} {colour.hex} · ~{Math.round(colour.proportion * 100)}%
          </li>
        ))}
      </ul>}
      {analysis && <details className="wardrobe-analysis">
        <summary>Model details</summary>
        {garment.generatedName && <p>Generated name: {garment.generatedName}</p>}
        {!!Object.keys(analysis.attributes ?? {}).length && <ul>
          {Object.entries(analysis.attributes ?? {}).map(([key, attribute]) => (
            <li key={key}>{attribute.value} {attribute.kind === "inferred" ? "(styling inference)" : "(visual estimate)"}</li>
          ))}
        </ul>}
        {prediction?.scores.length ? <p>Cosine similarities: {prediction.scores.map((score) =>
          score.label + " " + score.similarity.toFixed(3)).join(", ")}.</p> : null}
        {analysis.models && <p>{Object.values(analysis.models).join(" · ")}</p>}
      </details>}
      <form className="wardrobe-form" onSubmit={save}>
        <fieldset disabled={pending || confirmDelete}>
          <label>Name<input name="name" required maxLength={120} defaultValue={initial.name} /></label>
          <label>Category<CategorySelect value={category} onChange={setCategory} placeholder="Unassigned" /></label>
          {textInput("subcategory")}
          {textInput("colour")}
          {textInput("pattern")}
          <details>
            <summary>More garment details</summary>
            {(Object.keys(textFields) as TextField[]).filter((field) =>
              field !== "subcategory" && field !== "colour" && field !== "pattern").map(textInput)}
            <p>Separate colours and tags with commas.</p>
            {(Object.keys(tagFields) as TagField[]).map((field) => (
              <label key={field}>{tagFields[field]}<input name={field} maxLength={1000}
                defaultValue={initial.metadata[field]?.join(", ")} /></label>
            ))}
          </details>
          <div className="fashion-actions">
            <button className="fashion-button primary" type="submit">Save details</button>
            <button className="fashion-button" type="button" onClick={() => setConfirmDelete(true)}>Delete garment</button>
          </div>
        </fieldset>
        {!garment.queued && !confirmDelete && (
          <div className="wardrobe-confirm">
            <label className="wardrobe-check">
              <input type="checkbox" checked={replaceManual} disabled={pending}
                onChange={(event) => setReplaceManual(event.target.checked)} />
              Replace my name and classification if the new prediction is accepted
            </label>
            {garment.metadata.processedImage && garment.metadata.segmentationMask &&
              <button type="button" disabled={pending} onClick={() => void processPhoto(true)}>
                Reanalyse details and keep my edits
              </button>}
            <button className="fashion-button" type="button" disabled={pending} onClick={() => void processPhoto()}>
              {garment.processingStatus === "failed" ? "Retry processing" : garment.processedAt ? "Reprocess photo" : "Process photo"}
            </button>
          </div>
        )}
        {confirmDelete && (
          <div className="wardrobe-confirm">
            <p>Delete {garment.name} and its original photo? Saved looks will keep their other garments.</p>
            <div className="fashion-actions">
              <button type="button" className="fashion-button primary" disabled={pending} onClick={() => void remove()}>
                Confirm delete
              </button>
              <button type="button" className="fashion-button" disabled={pending} onClick={() => setConfirmDelete(false)}>
                Keep garment
              </button>
            </div>
          </div>
        )}
        {pending && <p role="status">{confirmDelete ? "Deleting garment…" : "Saving details…"}</p>}
        {error && <p role="alert">{error}</p>}
      </form>
    </WardrobeDialog>
  );
}
