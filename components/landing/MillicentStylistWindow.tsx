"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import "./MillicentStylistWindow.css";

type Message = {
  id: string;
  role: "assistant" | "user";
  content: string;
};

const welcomeMessage: Message = {
  id: "millicent-welcome",
  role: "assistant",
  content: "Hey! ♡ I'm Millicent, your personal stylist. What are we dressing up for today?",
};

const suggestedPrompts = [
  "Style me for college",
  "Find me a casual outfit",
  "Dress me for a party",
  "Surprise me!",
];

export default function MillicentStylistWindow() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([welcomeMessage]);
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesRef = useRef<HTMLDivElement>(null);
  const nextMessageId = useRef(0);

  useEffect(() => {
    const conversation = messagesRef.current;
    if (conversation) conversation.scrollTop = conversation.scrollHeight;
  }, [messages]);

  const submitMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const content = input.trim();
    if (!content) return;

    setMessages((current) => [
      ...current,
      {
        id: `user-${Date.now()}-${nextMessageId.current++}`,
        role: "user",
        content,
      },
    ]);
    setInput("");
    inputRef.current?.focus();
  };

  const selectSuggestedPrompt = (prompt: string) => {
    setInput(prompt);
    inputRef.current?.focus();
  };

  const hasUserMessage = messages.some((message) => message.role === "user");

  return (
    <aside className="stylist-window" aria-label="Millicent.exe personal stylist">
      <header className="stylist-window__titlebar">
        <span className="stylist-window__title">💖 MILLICENT.EXE 💖</span>
        <div className="stylist-window__controls" aria-hidden="true">
          <span className="stylist-window__control">_</span>
          <span className="stylist-window__control">□</span>
          <span className="stylist-window__control">×</span>
        </div>
      </header>

      <div className="stylist-window__status">
        <span className="stylist-window__avatar" aria-hidden="true">M</span>
        <span className="stylist-window__online-dot" aria-hidden="true" />
        <span>Millicent · Online now</span>
      </div>

      <div ref={messagesRef} className="stylist-window__messages" aria-label="Chat messages" aria-live="polite">
        {messages.map((message) => (
          <div
            className={`stylist-window__message stylist-window__message--${message.role}`}
            key={message.id}
          >
            {message.content}
          </div>
        ))}
        {!hasUserMessage && (
          <div className="stylist-window__suggestions" aria-label="Suggested prompts">
            <p className="stylist-window__suggestions-heading">A little inspiration... ✧</p>
            <div className="stylist-window__suggestions-grid">
              {suggestedPrompts.map((prompt) => (
                <button
                  className="stylist-window__suggestion"
                  key={prompt}
                  type="button"
                  onClick={() => selectSuggestedPrompt(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <form className="stylist-window__composer" onSubmit={submitMessage}>
        <label className="stylist-window__sr-only" htmlFor="millicent-message">
          Ask your stylist
        </label>
        <input
          ref={inputRef}
          id="millicent-message"
          type="text"
          placeholder="Ask your stylist..."
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button type="submit" disabled={!input.trim()}>SEND</button>
      </form>
    </aside>
  );
}
