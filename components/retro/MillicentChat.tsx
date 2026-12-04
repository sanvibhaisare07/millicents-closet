"use client";

import { useState, type FormEvent } from "react";
import type { OutfitRecommendation } from "@/lib/recommendations";

type Message = { from: "you" | "mili"; text: string };

export default function MillicentChat({ recommendation, onAsk }: { recommendation?: OutfitRecommendation; onAsk: (prompt: string) => string }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const send = (prompt: string) => {
    const clean = prompt.trim();
    if (!clean) return;
    const answer = onAsk(clean);
    setMessages((current) => [...current, { from: "you", text: clean }, { from: "mili", text: answer }]);
    setInput("");
  };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); send(input); };
  return <aside className="millicent-window" aria-label="Millicent.exe stylist chat">
    <header className="exe-titlebar"><span className="exe-app-icon">♡</span><strong>Millicent.exe</strong><div className="exe-window-controls"><span>_</span><span>□</span><span>×</span></div></header>
    <div className="exe-status"><span className="status-face">☺</span><span className="online-dot"/> Friend · online now · <b>♡</b></div>
    <div className="exe-chat-log" aria-live="polite">
      <div className="chat-sticker sticker-heart">♡</div><div className="chat-sticker sticker-sparkle">✦</div>
      <div className="chat-bubble mili-bubble"><span className="bubble-tail"/><strong>hey doll!!</strong>{recommendation ? <><br/>I put together <b>{recommendation.items.map((item) => item.name).join(" + ")}</b> from your wardrobe. {recommendation.explanation}<br/><span className="bubble-love">♡ ✨ ♡</span></> : <><br/>Add a top and a bottom (or a dress) and I’ll help style a look from your closet! <span className="bubble-love">♡</span></>}</div>
      {messages.map((message, index) => <div key={`${index}-${message.from}`} className={`chat-bubble ${message.from === "you" ? "you-bubble" : "mili-bubble"}`}>{message.text}</div>)}
      {messages.length === 0 && recommendation && <div className="chat-bubble you-bubble sample-reply">it looks so cute! ✨</div>}
    </div>
    <form className="exe-input-row" onSubmit={submit}><label className="sr-only" htmlFor="stylist-prompt">Ask the AI stylist</label><input id="stylist-prompt" value={input} onChange={(event) => setInput(event.target.value)} placeholder="> ask AI stylist..."/><button type="submit" aria-label="Send to stylist">✿</button><button type="button" aria-label="Ask for a cute idea" onClick={() => send("give me a cute outfit idea")}>♡</button></form>
    <div className="exe-microcopy">MILLICENT.EXE · YOUR CLOSET BESTIE <span>♥</span></div>
  </aside>;
}
