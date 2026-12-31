"use client";

import { useRef } from "react";

export default function Advice({ explanation }: { explanation?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button className="fashion-button" type="button" onClick={() => dialog.current?.showModal()}>
        Millicent’s Advice
      </button>
      <dialog ref={dialog} className="fashion-advice" aria-labelledby="advice-title">
        <h2 id="advice-title">Millicent’s Advice</h2>
        <p>{explanation || "Generate an outfit to see why the pieces work together. Choose Options to style a particular garment."}</p>
        <form method="dialog"><button className="fashion-button primary">Close</button></form>
      </dialog>
    </>
  );
}
