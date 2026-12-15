"use client";

import Image from "next/image";
import { useState, type FormEvent } from "react";
import CategorySelect from "./CategorySelect";
import WardrobeDialog from "./WardrobeDialog";
import { deleteGarment, updateGarment } from "@/lib/studio/wardrobe-client";
import { tagFields, textFields, type TagField, type TextField, type WardrobeGarment } from "@/lib/studio/wardrobe-contract";

export default function GarmentDetails({ garment, onClose, onSaved, onDeleted }: {
  garment: WardrobeGarment;
  onClose: () => void;
  onSaved: (garment: WardrobeGarment) => void;
  onDeleted: (id: string) => void;
}) {
  const [category, setCategory] = useState<string>(garment.category);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || confirmDelete) return;
    const fields = new FormData(event.currentTarget);
    const payload = {
      name: fields.get("name"),
      category,
      ...Object.fromEntries(Object.keys(textFields).map((field) => [field, fields.get(field)])),
      ...Object.fromEntries(Object.keys(tagFields).map((field) => [
        field, String(fields.get(field) ?? "").split(",").map((tag) => tag.trim()).filter(Boolean),
      ])),
    };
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

  function textInput(field: TextField) {
    return <label key={field}>{textFields[field]}<input name={field} maxLength={120} defaultValue={garment.metadata[field]} /></label>;
  }

  return (
    <WardrobeDialog title={garment.name} busy={pending} onClose={onClose}>
      <Image src={garment.metadata.originalImage} alt={garment.name} width={320} height={240}
        className="wardrobe-detail-photo" unoptimized />
      <form className="wardrobe-form" onSubmit={save}>
        <fieldset disabled={pending || confirmDelete}>
          <label>Name<input name="name" required maxLength={120} defaultValue={garment.name} /></label>
          <label>Category<CategorySelect required value={category} onChange={setCategory} /></label>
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
                defaultValue={garment.metadata[field]?.join(", ")} /></label>
            ))}
          </details>
          <div className="fashion-actions">
            <button className="fashion-button primary" type="submit">Save details</button>
            <button className="fashion-button" type="button" onClick={() => setConfirmDelete(true)}>Delete garment</button>
          </div>
        </fieldset>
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
