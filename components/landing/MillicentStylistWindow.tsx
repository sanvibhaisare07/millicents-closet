import "./MillicentStylistWindow.css";

export default function MillicentStylistWindow() {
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

      <div className="stylist-window__messages" aria-label="Chat messages">
        <div className="stylist-window__message">
          Hey doll! ♡ I&apos;m Millicent, your personal stylist. What are we dressing up for today?
        </div>
      </div>

      <div className="stylist-window__composer">
        <label className="stylist-window__sr-only" htmlFor="millicent-message">
          Ask your stylist
        </label>
        <input id="millicent-message" type="text" placeholder="Ask your stylist..." />
        <button type="button">SEND</button>
      </div>
    </aside>
  );
}
