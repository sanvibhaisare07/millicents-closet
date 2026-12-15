"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type FormEvent } from "react";
import CategorySelect from "./CategorySelect";
import WardrobeDialog from "./WardrobeDialog";
import { uploadGarments } from "@/lib/studio/wardrobe-client";
import {
  imageTypes, maxImageBytes, maxImageDimension, maxImagePixels, maxUploadFiles, type WardrobeGarment,
} from "@/lib/studio/wardrobe-contract";

interface Draft {
  id: string;
  file: File;
  preview: string;
  name: string;
  category: string;
  subcategory: string;
  colour: string;
  error?: string;
}

async function validateFile(file: File) {
  if (!file.size) throw new Error("The image is empty.");
  if (file.size > maxImageBytes) throw new Error("Images must be 10 MB or smaller.");
  if (!imageTypes.includes(file.type) && (file.type || !/\.(jpe?g|png|webp)$/i.test(file.name))) {
    throw new Error("Choose a JPEG, PNG, or WebP image.");
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("The image could not be decoded."); });
  const { width, height } = bitmap;
  bitmap.close();
  if (width > maxImageDimension || height > maxImageDimension || width * height > maxImagePixels) {
    throw new Error("Images must be at most 8192 pixels per side and 24 megapixels.");
  }
}

export default function UploadClothes({ onClose, onSaved }: {
  onClose: () => void;
  onSaved: (garments: WardrobeGarment[], failed: number) => void;
}) {
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const previews = useRef(new Set<string>());
  const mounted = useRef(false);
  const pending = reading || uploading;

  useEffect(() => {
    mounted.current = true;
    const urls = previews.current;
    return () => {
      mounted.current = false;
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  function release(preview: string) {
    URL.revokeObjectURL(preview);
    previews.current.delete(preview);
  }

  function change(id: string, fields: Partial<Draft>) {
    setDrafts((current) => current.map((draft) => draft.id === id ? { ...draft, ...fields } : draft));
  }

  async function add(files: File[]) {
    if (!files.length) return;
    if (files.length + drafts.length > maxUploadFiles) {
      setErrors(["You can upload up to 20 images at a time."]);
      return;
    }
    setReading(true);
    setErrors([]);
    const accepted: Draft[] = [];
    const failures: string[] = [];
    for (const file of files) {
      try {
        await validateFile(file);
        if (!mounted.current) return;
        const preview = URL.createObjectURL(file);
        previews.current.add(preview);
        accepted.push({
          id: crypto.randomUUID(), file, preview, name: file.name.replace(/\.[^.]+$/, "").trim().slice(0, 120),
          category: "", subcategory: "", colour: "",
        });
      } catch (error) {
        failures.push(file.name + " — " + (error instanceof Error ? error.message : "Unable to read the file."));
      }
    }
    if (!mounted.current) return;
    setDrafts((current) => [...current, ...accepted]);
    setErrors(failures);
    setReading(false);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !drafts.length) return;
    setUploading(true);
    setErrors([]);
    setNotice("");
    try {
      const results = await uploadGarments(drafts.map(({ file, name, category, subcategory, colour }) => ({
        file, details: { name, category, subcategory, colour },
      })));
      const saved: WardrobeGarment[] = [];
      const remaining: Draft[] = [];
      for (const result of results) {
        const draft = drafts[result.index];
        if ("garment" in result) {
          saved.push(result.garment);
          release(draft.preview);
        } else {
          remaining.push({ ...draft, error: result.error });
        }
      }
      if (mounted.current) {
        setDrafts(remaining);
        if (remaining.length && saved.length) {
          setNotice(saved.length + " saved. Review the remaining " + remaining.length + " before retrying.");
        }
      }
      if (saved.length) onSaved(saved, remaining.length);
      if (!remaining.length && mounted.current) onClose();
    } catch (error) {
      if (mounted.current) setErrors([error instanceof Error ? error.message : "Upload failed. Try again."]);
    } finally {
      if (mounted.current) setUploading(false);
    }
  }

  return (
    <WardrobeDialog title="Upload Clothes" busy={pending} onClose={onClose}>
      <form className="wardrobe-form" onSubmit={submit}>
        <fieldset disabled={pending}>
          <label>Choose clothing photos
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              onChange={(event) => {
                const files = Array.from(event.currentTarget.files ?? []);
                event.currentTarget.value = "";
                void add(files);
              }} />
          </label>
          <p>JPEG, PNG, or WebP. Up to 20 images, 10 MB each.</p>
          {drafts.length > 1 && <label>Category for all images
            <CategorySelect value="" placeholder="Apply a category to all images" onChange={(category) => {
              if (category) setDrafts((current) => current.map((draft) => ({ ...draft, category })));
            }} />
          </label>}
          {drafts.map((draft, index) => (
            <fieldset className="wardrobe-upload-row" key={draft.id}>
              <legend>Image {index + 1}</legend>
              <Image src={draft.preview} alt={"Preview of " + draft.file.name} width={96} height={96} unoptimized />
              <div>
                <label>Name<input required maxLength={120} value={draft.name}
                  onChange={(event) => change(draft.id, { name: event.target.value, error: undefined })} /></label>
                <label>Category<CategorySelect required value={draft.category}
                  onChange={(category) => change(draft.id, { category, error: undefined })} /></label>
                <label>Subcategory (optional)<input maxLength={120} value={draft.subcategory}
                  onChange={(event) => change(draft.id, { subcategory: event.target.value })} /></label>
                <label>Primary colour (optional)<input maxLength={120} value={draft.colour}
                  onChange={(event) => change(draft.id, { colour: event.target.value })} /></label>
                <button type="button" className="fashion-button" onClick={() => {
                  release(draft.preview);
                  setDrafts((current) => current.filter(({ id }) => id !== draft.id));
                }}>Remove image {index + 1}</button>
                {draft.error && <p role="alert">{draft.error}</p>}
              </div>
            </fieldset>
          ))}
          <button className="fashion-button primary" disabled={!drafts.length} type="submit">
            {uploading ? "Uploading…" : "Add to Wardrobe"}
          </button>
        </fieldset>
        {reading && <p role="status">Checking images…</p>}
        {uploading && <p role="status">Uploading and saving your photos…</p>}
        {notice && <p role="status">{notice}</p>}
        {errors.length > 0 && <ul role="alert">{errors.map((error, index) => <li key={index}>{error}</li>)}</ul>}
      </form>
    </WardrobeDialog>
  );
}
