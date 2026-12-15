"use client";
/* eslint-disable @next/next/no-img-element -- The user-owned blob needs direct local canvas editing. */

import Image from "next/image";
import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent, type SyntheticEvent } from "react";
import { removeBorderBackground } from "@/lib/background-removal";
import { warpGarmentToAvatar } from "@/lib/garment-warp";
import { defaultAvatarPlacement, type AvatarPlacement, type ClothingCategory } from "@/lib/wardrobe";

export interface FittedGarmentDraft {
  name: string;
  category: ClothingCategory;
  colour: string;
  image: Blob;
  placement: AvatarPlacement;
}

const garmentCategories: ClothingCategory[] = ["Tops", "Bottoms", "Dresses", "Outerwear", "Shoes", "Bags", "Accessories"];

/** Crop transparent photo margins so fitting controls describe the clothing itself. */
function cropTransparentPixels(source: HTMLCanvasElement): HTMLCanvasElement {
  const context = source.getContext("2d", { willReadFrequently: true });
  if (!context) return source;
  const { data } = context.getImageData(0, 0, source.width, source.height);
  let left = source.width;
  let top = source.height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < source.height; y += 1) {
    for (let x = 0; x < source.width; x += 1) {
      if (data[(y * source.width + x) * 4 + 3] <= 8) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < left || bottom < top) return source;
  const padding = 2;
  left = Math.max(0, left - padding);
  top = Math.max(0, top - padding);
  right = Math.min(source.width - 1, right + padding);
  bottom = Math.min(source.height - 1, bottom + padding);
  const cropped = document.createElement("canvas");
  cropped.width = right - left + 1;
  cropped.height = bottom - top + 1;
  cropped.getContext("2d")?.drawImage(source, left, top, cropped.width, cropped.height, 0, 0, cropped.width, cropped.height);
  return cropped;
}

export default function GarmentFittingStudio({ file, initialCategory, onCancel, onSave }: {
  file: File;
  initialCategory: ClothingCategory;
  onCancel: () => void;
  onSave: (draft: FittedGarmentDraft) => Promise<void>;
}) {
  const sourceUrl = useMemo(() => URL.createObjectURL(file), [file]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fittedCanvasRef = useRef<HTMLCanvasElement>(null);
  const sourcePixels = useRef<ImageData | null>(null);
  const dragState = useRef<{ x: number; y: number; pointerX: number; pointerY: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const [fittedPreviewUrl, setFittedPreviewUrl] = useState("");
  const [tolerance, setTolerance] = useState(42);
  const [brushSize, setBrushSize] = useState(38);
  const [eraserOn, setEraserOn] = useState(false);
  const [backgroundMessage, setBackgroundMessage] = useState("Preparing transparent cutout…");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState(file.name.replace(/\.[^.]+$/, "").slice(0, 30) || "My new piece");
  const [category, setCategory] = useState<ClothingCategory>(initialCategory);
  const [colour, setColour] = useState("");
  const [placement, setPlacement] = useState<AvatarPlacement>(() => defaultAvatarPlacement(initialCategory));
  useEffect(() => () => URL.revokeObjectURL(sourceUrl), [sourceUrl]);
  useEffect(() => {
    const canvas = fittedCanvasRef.current;
    if (!canvas || !previewUrl) { setFittedPreviewUrl(""); return; }
    let cancelled = false;
    const image = new window.Image();
    image.onload = () => {
      if (cancelled) return;
      canvas.width = 864;
      canvas.height = 1152;
      warpGarmentToAvatar(image, category, placement, canvas);
      setFittedPreviewUrl(canvas.toDataURL("image/png"));
    };
    image.onerror = () => setError("The clothing cutout could not be mapped onto the doll.");
    image.src = previewUrl;
    return () => { cancelled = true; };
  }, [category, placement, previewUrl]);

  const removeBackground = (amount: number) => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context || !sourcePixels.current) return;
    context.putImageData(sourcePixels.current, 0, 0);
    const removed = removeBorderBackground(canvas, amount);
    setBackgroundMessage(removed > 0 ? `Removed ${removed.toLocaleString()} border-connected background pixels. Brush away leftovers.` : "No matching solid border background found. Use the eraser brush to remove the backdrop.");
    setPreviewUrl(cropTransparentPixels(canvas).toDataURL("image/png"));
  };

  const loadSource = (event: SyntheticEvent<HTMLImageElement>) => {
    const image = event.currentTarget;
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d", { willReadFrequently: true });
    if (!canvas || !context) { setError("This browser cannot open the clothing editor canvas."); return; }
    const scale = Math.min(1, 1400 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    sourcePixels.current = context.getImageData(0, 0, canvas.width, canvas.height);
    setReady(true);
    removeBackground(42);
  };

  const eraseAt = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!eraserOn || !dragState.current) return;
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.save();
    context.globalCompositeOperation = "destination-out";
    context.beginPath();
    context.arc((event.clientX - rect.left) * scaleX, (event.clientY - rect.top) * scaleY, (brushSize / 2) * scaleX, 0, Math.PI * 2);
    context.fill();
    context.restore();
  };

  const startErase = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!eraserOn) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragState.current = { x: 0, y: 0, pointerX: event.clientX, pointerY: event.clientY };
    eraseAt(event);
  };
  const finishErase = (event: PointerEvent<HTMLCanvasElement>) => {
    dragState.current = null;
    setPreviewUrl(cropTransparentPixels(event.currentTarget).toDataURL("image/png"));
  };

  const changeCategory = (nextCategory: ClothingCategory) => {
    setCategory(nextCategory);
    setPlacement(defaultAvatarPlacement(nextCategory));
  };
  const dragGarment = (event: PointerEvent<HTMLImageElement>) => {
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect || !dragState.current) return;
    setPlacement((current) => ({
      ...current,
      x: Math.max(0, Math.min(100 - current.width, dragState.current!.x + ((event.clientX - dragState.current!.pointerX) / rect.width) * 100)),
      y: Math.max(0, Math.min(100 - current.height, dragState.current!.y + ((event.clientY - dragState.current!.pointerY) / rect.height) * 100)),
    }));
  };
  const startDragGarment = (event: PointerEvent<HTMLImageElement>) => {
    const rect = event.currentTarget.parentElement?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragState.current = { x: placement.x, y: placement.y, pointerX: event.clientX, pointerY: event.clientY };
  };
  const stopDragGarment = () => { dragState.current = null; };

  const updatePlacement = (field: keyof AvatarPlacement, value: number) => {
    setPlacement((current) => ({ ...current, [field]: value }));
  };

  const saveDraft = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas || !ready) return;
    setSaving(true);
    setError("");
    try {
      const fittedImage = fittedCanvasRef.current;
      if (!fittedPreviewUrl || !fittedImage) throw new Error("Wait for the pixel fit preview to finish before saving.");
      const image = await new Promise<Blob>((resolve, reject) => fittedImage.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The fitted clothing image could not be prepared.")), "image/png"));
      await onSave({ name: name.trim() || "My new piece", category, colour: colour.trim(), image, placement: { x: 0, y: 0, width: 100, height: 100 } });
    } catch (saveError) { setError(saveError instanceof Error ? saveError.message : "Could not save this fitted piece."); }
    finally { setSaving(false); }
  };

  return <div className="fitting-backdrop" role="presentation"><section className="fitting-window" role="dialog" aria-modal="true" aria-labelledby="fit-editor-title">
    <header className="fitting-titlebar"><span>✂</span><strong id="fit-editor-title">Garment cutout & fitting studio</strong><button type="button" onClick={onCancel} aria-label="Close fitting studio">×</button></header>
    <p className="fitting-subtitle">Clear the photo background, choose the clothing type, then adjust its body fit. The pixel mesh shapes tops at the waist and follows the doll’s hips and legs.</p>
    <form className="fitting-form" onSubmit={saveDraft}>
      <canvas ref={fittedCanvasRef} className="fitted-garment-buffer" aria-hidden="true"/>
      <div className="fitting-workbench">
        <div className="cutout-column"><div className="cutout-heading"><strong>1 · CLEAN THE PHOTO</strong><span>transparent checkerboard</span></div><div className={`cutout-canvas-wrap${eraserOn ? " eraser-active" : ""}`}><canvas ref={canvasRef} onPointerDown={startErase} onPointerMove={eraseAt} onPointerUp={finishErase} onPointerCancel={finishErase} aria-label="Clothing photo background editor"/><img src={sourceUrl} alt="" className="fit-source-image" onLoad={loadSource}/><span className="brush-cursor" aria-hidden="true"/></div><div className="cutout-buttons"><button type="button" onClick={() => removeBackground(tolerance)}>Remove background</button><button type="button" className={eraserOn ? "selected-erase" : ""} onClick={() => setEraserOn((active) => !active)}>{eraserOn ? "Eraser on · click to finish" : "Erase by hand"}</button><button type="button" onClick={() => { const canvas = canvasRef.current; const source = document.querySelector<HTMLImageElement>(".fit-source-image"); const context = canvas?.getContext("2d"); if (canvas && context && source?.complete) { context.clearRect(0, 0, canvas.width, canvas.height); context.drawImage(source, 0, 0, canvas.width, canvas.height); sourcePixels.current = context.getImageData(0, 0, canvas.width, canvas.height); setPreviewUrl(cropTransparentPixels(canvas).toDataURL("image/png")); setBackgroundMessage("Original photo restored. Remove the background again when ready."); } }}>Restore photo</button></div><label className="fitting-range">Background tolerance <input type="range" min="8" max="100" value={tolerance} onChange={(event) => setTolerance(Number(event.target.value))}/><span>{tolerance}</span></label><label className="fitting-range">Eraser size <input type="range" min="10" max="110" value={brushSize} onChange={(event) => setBrushSize(Number(event.target.value))}/><span>{brushSize}px</span></label><p className="cutout-status" role="status">{ready ? backgroundMessage : "Loading your photo…"}</p><p className="fitting-hint">Automatic removal works best with a plain, even background. Use “Erase by hand” for leftover background pixels.</p></div>
        <div className="doll-fit-column"><div className="cutout-heading"><strong>2 · FIT IT ON MILLICENT</strong><span>mesh warped to body contours</span></div><div className="fit-doll-preview"><Image src="/game-assets/millicent-doll-updated.png" alt="Millicent fitting preview" fill sizes="220px"/><div className="fit-doll-garment-box">{fittedPreviewUrl && <img className="fit-preview-garment" src={fittedPreviewUrl} alt="Body-shaped clothing fit preview" draggable={false} onPointerDown={startDragGarment} onPointerMove={dragGarment} onPointerUp={stopDragGarment} onPointerCancel={stopDragGarment} style={{ left: 0, top: 0, width: "100%", height: "100%" }}/>}</div><Image className="fit-doll-arms" src="/game-assets/millicent-front-arms.png" alt="" width={263} height={388} aria-hidden="true" unoptimized/></div><div className="fit-doll-caption">PIXEL MESH · 864 × 1152</div></div>
        <div className="fit-controls"><strong>3 · PIECE DETAILS</strong><label>Clothing type<select value={category} onChange={(event) => changeCategory(event.target.value as ClothingCategory)}>{garmentCategories.map((entry) => <option key={entry}>{entry}</option>)}</select></label><label>Piece name<input value={name} onChange={(event) => setName(event.target.value)} maxLength={30}/></label><label>Main colour (optional)<input value={colour} onChange={(event) => setColour(event.target.value)} placeholder="Add the colour for styling"/></label><div className="fit-range-heading">FITTING CONTROLS</div>{([ ["x", "Horizontal", 0, 85], ["y", "Vertical", 0, 85], ["width", "Width", 8, 90], ["height", "Height", 8, 90] ] as const).map(([key, label, min, max]) => <label className="fitting-range" key={key}>{label}<input type="range" min={min} max={max} step="0.5" value={placement[key]} onChange={(event) => updatePlacement(key, Number(event.target.value))}/><span>{Math.round(placement[key])}%</span></label>)}<button type="button" className="reset-fit" onClick={() => setPlacement(defaultAvatarPlacement(category))}>Reset to {category.toLowerCase()} position</button><p className="fit-coordinate-note">Position is stored relative to the doll image and reused every time this garment is worn.</p></div>
      </div>
      {error && <p className="fitting-error" role="alert">{error}</p>}
      <div className="fitting-actions"><button type="button" className="cancel-fit" onClick={onCancel}>Cancel</button><button type="submit" className="save-fitted-garment" disabled={!ready || !fittedPreviewUrl || saving}>{saving ? "Saving…" : "Add fitted piece to wardrobe"}</button></div>
    </form>
  </section></div>;
}


