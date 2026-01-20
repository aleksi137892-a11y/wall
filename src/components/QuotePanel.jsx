import React from "react";

export default function QuotePanel({ quote, onClose }) {
  const isVisible = Boolean(quote);
  return (
    <aside
      className={`quote-panel ${isVisible ? "is-visible" : ""}`}
      aria-hidden={!isVisible}
    >
      <div className="quote-panel-header">
        <div className="quote-panel-label">Quote</div>
        {isVisible && (
          <button type="button" className="quote-panel-close" onClick={onClose}>
            Close
          </button>
        )}
      </div>
      {isVisible ? (
        <div className="quote-panel-body" aria-live="polite">
          <p className="quote-panel-quote">“{quote.quote}”</p>
          <div className="quote-panel-attribution">{quote.attribution}</div>
          <div className="quote-panel-role">{quote.role}</div>
          <div className="quote-panel-context">{quote.context}</div>
        </div>
      ) : (
        <div className="quote-panel-empty">Select a name to reveal a quote.</div>
      )}
    </aside>
  );
}
