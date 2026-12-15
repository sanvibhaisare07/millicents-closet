"use client";

import { useEffect, useRef, type ReactNode } from "react";

export default function WardrobeDialog({ children, title, busy, onClose }: {
  children: ReactNode;
  title: string;
  busy: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => { dialog.current?.showModal(); }, []);

  return (
    <dialog ref={dialog} className="fashion-advice wardrobe-dialog" aria-labelledby="wardrobe-dialog-title"
      onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <h2 id="wardrobe-dialog-title">{title}</h2>
      {children}
      <button className="fashion-button" type="button" disabled={busy} onClick={() => dialog.current?.close()}>Close</button>
    </dialog>
  );
}
