"use client";

import { useRef } from "react";

export default function Advice() {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button className="fashion-button" type="button" onClick={() => dialog.current?.showModal()}>
        Millicent’s Advice
      </button>
      <dialog ref={dialog} className="fashion-advice" aria-labelledby="advice-title">
        <h2 id="advice-title">Millicent’s Advice</h2>
        <p>Welcome. What would you like help styling?</p>
        <label htmlFor="styling-request">Styling request</label>
        <textarea id="styling-request" rows={3} aria-describedby="advice-status" />
        <p id="advice-status">AI recommendations are coming in a future update. Requests stay in this window.</p>
        <form method="dialog"><button className="fashion-button primary">Close</button></form>
      </dialog>
    </>
  );
}
