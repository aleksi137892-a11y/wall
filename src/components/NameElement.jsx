import React from "react";

export default function NameElement({
  name,
  isFocused,
  isDimmed,
  isHighlighted,
  onActivate,
  onHover,
}) {
  const opacity = isFocused ? 1 : isDimmed ? 0.25 : name.opacity;
  const finalOpacity = isHighlighted ? 1 : opacity;
  return (
    <button
      type="button"
      className={`memorial-name ${isFocused ? "is-focused" : ""} ${
        isHighlighted ? "is-highlighted" : ""
      }`}
      style={{
        left: `${name.x}px`,
        top: `${name.y}px`,
        fontFamily:
          name.fontFamily === "edict"
            ? "var(--font-display)"
            : name.fontFamily === "american"
              ? "var(--font-sans)"
              : name.fontFamily === "trio"
                ? "var(--font-utility)"
                : "var(--font-serif)",
        fontSize: `${name.size}px`,
        fontWeight: name.weight,
        letterSpacing: `${name.tracking}em`,
        fontStyle: name.style,
        lineHeight: `${name.lineHeight}px`,
        opacity: finalOpacity,
      }}
      onClick={onActivate}
      onMouseEnter={() => onHover(name.id)}
      onMouseLeave={() => onHover(null)}
      data-no-pan="true"
      aria-label={`Memorial name: ${name.text}`}
      aria-pressed={isFocused}
    >
      {name.displayText}
    </button>
  );
}
