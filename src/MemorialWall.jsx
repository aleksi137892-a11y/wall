import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import NameElement from "./components/NameElement.jsx";
import QuotePanel from "./components/QuotePanel.jsx";
import profilesData from "./data/registry_of_courage_VERIFIED.json";

const MIN_SCALE = 0.7;
const MAX_SCALE = 1.4;
const PAN_MARGIN = 120;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getPanBounds(viewport, canvas, scale) {
  const minX = viewport.width - canvas.width * scale - PAN_MARGIN;
  const maxX = PAN_MARGIN;
  const minY = viewport.height - canvas.height * scale - PAN_MARGIN;
  const maxY = PAN_MARGIN;
  if (viewport.width > canvas.width * scale) {
    const centeredX = (viewport.width - canvas.width * scale) / 2;
    return {
      minX: centeredX,
      maxX: centeredX,
      minY,
      maxY,
    };
  }
  if (viewport.height > canvas.height * scale) {
    const centeredY = (viewport.height - canvas.height * scale) / 2;
    return {
      minX,
      maxX,
      minY: centeredY,
      maxY: centeredY,
    };
  }
  return { minX, maxX, minY, maxY };
}

export default function MemorialWall({ layout }) {
  const containerRef = useRef(null);
  const transformRef = useRef({ x: 0, y: 0, scale: 1 });
  const velocityRef = useRef({ x: 0, y: 0 });
  const lastPointerRef = useRef({ x: 0, y: 0, time: 0 });
  const draggingRef = useRef(false);
  const inertiaRef = useRef(null);
  const reduceMotionRef = useRef(false);
  const searchInputRef = useRef(null);

  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const [isAutoPanning, setIsAutoPanning] = useState(false);
  const [focusedNameId, setFocusedNameId] = useState(null);
  const [hoveredId, setHoveredId] = useState(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeResultIndex, setActiveResultIndex] = useState(0);
  const [activeProfileSlug, setActiveProfileSlug] = useState(null);
  const profiles = useMemo(() => {
    const individuals = profilesData.individuals || [];
    return individuals.map((person) => ({
      ...person,
      slug: person.id || person.name.toLowerCase().replace(/\s+/g, "-"),
      photoUrl: person.photoUrl || null,
    }));
  }, []);

  const profileByName = useMemo(() => {
    const map = new Map();
    profiles.forEach((person) => {
      map.set(person.name, person);
    });
    return map;
  }, [profiles]);

  const profileBySlug = useMemo(() => {
    const map = new Map();
    profiles.forEach((person) => {
      map.set(person.slug, person);
    });
    return map;
  }, [profiles]);

  const navigationOrder = useMemo(() => {
    const withQuotes = profiles.filter((person) => Boolean(person.quote));
    const withoutQuotes = profiles.filter((person) => !person.quote);
    const seededShuffle = (items) => {
      let seed = 20260119;
      return [...items].sort(() => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280 - 0.5;
      });
    };
    return [...seededShuffle(withQuotes), ...seededShuffle(withoutQuotes)];
  }, [profiles]);

  const navigateToProfile = (slug) => {
    const nextSlug = slug ? slug.toLowerCase() : null;
    if (nextSlug) {
      window.history.pushState({ profile: nextSlug }, "", `/profile/${nextSlug}`);
    } else {
      window.history.pushState({}, "", "/memorial/");
    }
    setActiveProfileSlug(nextSlug);
  };

  useEffect(() => {
    const handlePopState = () => {
      const match = window.location.pathname.match(/\/profile\/([^/]+)/);
      if (match) {
        setActiveProfileSlug(match[1]);
      } else {
        setActiveProfileSlug(null);
      }
    };
    handlePopState();
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const canvas = layout.canvas;

  const updateTransform = (next) => {
    transformRef.current = next;
    setTransform(next);
  };

  const clampTransform = (next) => {
    const viewport = containerRef.current?.getBoundingClientRect();
    if (!viewport) return next;
    const bounds = getPanBounds(
      { width: viewport.width, height: viewport.height },
      canvas,
      next.scale
    );
    return {
      ...next,
      x: clamp(next.x, bounds.minX, bounds.maxX),
      y: clamp(next.y, bounds.minY, bounds.maxY),
    };
  };

  useLayoutEffect(() => {
    const viewport = containerRef.current?.getBoundingClientRect();
    if (!viewport) return;
    const fitScale = Math.min(
      viewport.width / canvas.width,
      viewport.height / canvas.height
    );
    const scale = Math.min(Math.max(fitScale * 0.96, MIN_SCALE), MAX_SCALE);
    const initial = {
      x: (viewport.width - canvas.width * scale) / 2,
      y: (viewport.height - canvas.height * scale) / 2,
      scale,
    };
    updateTransform(clampTransform(initial));
  }, [canvas.width, canvas.height]);

  useEffect(() => {
    const handleResize = () => {
      updateTransform(clampTransform(transformRef.current));
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreference = () => {
      reduceMotionRef.current = media.matches;
    };
    updatePreference();
    media.addEventListener("change", updatePreference);
    return () => media.removeEventListener("change", updatePreference);
  }, []);

  useEffect(() => {
    if (isSearchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchOpen]);

  const stopInertia = () => {
    if (inertiaRef.current) {
      cancelAnimationFrame(inertiaRef.current);
      inertiaRef.current = null;
    }
  };

  const startInertia = () => {
    if (reduceMotionRef.current) return;
    stopInertia();
    const step = () => {
      const velocity = velocityRef.current;
      velocity.x *= 0.92;
      velocity.y *= 0.92;
      if (Math.abs(velocity.x) < 0.03 && Math.abs(velocity.y) < 0.03) {
        stopInertia();
        return;
      }
      const next = clampTransform({
        ...transformRef.current,
        x: transformRef.current.x + velocity.x,
        y: transformRef.current.y + velocity.y,
      });
      updateTransform(next);
      inertiaRef.current = requestAnimationFrame(step);
    };
    inertiaRef.current = requestAnimationFrame(step);
  };

  const handlePointerDown = (event) => {
    if (event.button !== 0) return;
    if (event.target.closest("[data-no-pan='true']")) return;
    draggingRef.current = true;
    stopInertia();
    velocityRef.current = { x: 0, y: 0 };
    lastPointerRef.current = {
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
    };
  };

  const handlePointerMove = (event) => {
    if (!draggingRef.current) return;
    const last = lastPointerRef.current;
    const now = performance.now();
    const dx = event.clientX - last.x;
    const dy = event.clientY - last.y;
    const dt = Math.max(now - last.time, 1);
    velocityRef.current = {
      x: (dx / dt) * 12,
      y: (dy / dt) * 12,
    };
    lastPointerRef.current = { x: event.clientX, y: event.clientY, time: now };
    const next = clampTransform({
      ...transformRef.current,
      x: transformRef.current.x + dx,
      y: transformRef.current.y + dy,
    });
    updateTransform(next);
  };

  const handlePointerUp = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    startInertia();
  };

  const handleWheel = (event) => {
    event.preventDefault();
    const viewport = containerRef.current?.getBoundingClientRect();
    if (!viewport) return;
    const scaleChange = -event.deltaY * 0.001;
    const nextScale = clamp(
      transformRef.current.scale * (1 + scaleChange),
      MIN_SCALE,
      MAX_SCALE
    );
    const originX = event.clientX - viewport.left;
    const originY = event.clientY - viewport.top;
    const worldX = (originX - transformRef.current.x) / transformRef.current.scale;
    const worldY = (originY - transformRef.current.y) / transformRef.current.scale;
    const next = clampTransform({
      x: originX - worldX * nextScale,
      y: originY - worldY * nextScale,
      scale: nextScale,
    });
    updateTransform(next);
  };

  const focusName = (name) => {
    setFocusedNameId(name.id);
    const viewport = containerRef.current?.getBoundingClientRect();
    if (!viewport) return;
    const next = clampTransform({
      scale: transformRef.current.scale,
      x: viewport.width / 2 - name.x * transformRef.current.scale,
      y: viewport.height / 2 - name.y * transformRef.current.scale,
    });
    setIsAutoPanning(!reduceMotionRef.current);
    updateTransform(next);
    window.setTimeout(() => setIsAutoPanning(false), 350);
  };

  const clearFocus = () => {
    setFocusedNameId(null);
  };

  useEffect(() => {
    const handleKeyDown = (event) => {
      const activeElement = document.activeElement;
      const isTyping =
        activeElement &&
        (activeElement.tagName === "INPUT" || activeElement.tagName === "TEXTAREA");
      if (isTyping && !isSearchOpen && event.key !== "Escape") {
        return;
      }
      const results = layout.names.filter((name) => {
        const profile = profileByName.get(name.rawText);
        const haystack = [
          name.rawText,
          profile?.role,
          profile?.action,
          profile?.category,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(searchQuery.trim().toLowerCase());
      });
      if (event.key === "/") {
        event.preventDefault();
        setIsSearchOpen(true);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        setIsSearchOpen(true);
        return;
      }
      if (event.key === "Escape") {
        if (isSearchOpen) {
          setIsSearchOpen(false);
          setSearchQuery("");
          return;
        }
        clearFocus();
        return;
      }
      if (isSearchOpen) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          setActiveResultIndex((prev) =>
            Math.min(prev + 1, Math.max(results.length - 1, 0))
          );
        }
        if (event.key === "ArrowUp") {
          event.preventDefault();
          setActiveResultIndex((prev) => Math.max(prev - 1, 0));
        }
        if (event.key === "Enter") {
          event.preventDefault();
          const result = results[activeResultIndex];
          if (result) {
            focusName(result);
            const profile = profileByName.get(result.rawText);
            if (profile) {
              navigateToProfile(profile.slug);
            }
            setIsSearchOpen(false);
            setSearchQuery("");
          }
        }
        return;
      }
      if (
        event.key === "ArrowUp" ||
        event.key === "ArrowDown" ||
        event.key === "ArrowLeft" ||
        event.key === "ArrowRight"
      ) {
        event.preventDefault();
        const delta = 60;
        const next = {
          ...transformRef.current,
          x:
            transformRef.current.x +
            (event.key === "ArrowLeft" ? delta : event.key === "ArrowRight" ? -delta : 0),
          y:
            transformRef.current.y +
            (event.key === "ArrowUp" ? delta : event.key === "ArrowDown" ? -delta : 0),
        };
        updateTransform(clampTransform(next));
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSearchOpen, activeResultIndex, layout.names, searchQuery]);

  const focusedName = layout.names.find((name) => name.id === focusedNameId) || null;
  const focusedQuote = focusedName?.quoteId
    ? layout.quotes.find((quote) => quote.id === focusedName.quoteId)
    : null;
  const searchResults = layout.names.filter((name) => {
    const profile = profileByName.get(name.rawText);
    const haystack = [
      name.rawText,
      profile?.role,
      profile?.action,
      profile?.category,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(searchQuery.trim().toLowerCase());
  });
  const searchMatchIds = new Set(searchResults.map((result) => result.id));
  const limitedResults = searchQuery ? searchResults.slice(0, 8) : [];
  const safeIndex = Math.min(activeResultIndex, Math.max(limitedResults.length - 1, 0));

  const hoveredName = hoveredId
    ? layout.names.find((name) => name.id === hoveredId)
    : null;
  const hoveredQuote = hoveredId
    ? layout.quotes.find((quote) => quote.id === hoveredId)
    : null;
  const linkedQuoteId = hoveredName?.quoteId || null;
  const linkedNameId = hoveredQuote
    ? layout.names.find((name) => name.rawText === hoveredQuote.attribution)?.id
    : null;

  const activeProfile = activeProfileSlug ? profileBySlug.get(activeProfileSlug) : null;
  const activeProfileIndex = activeProfile
    ? navigationOrder.findIndex((person) => person.slug === activeProfile.slug)
    : -1;
  const prevProfile =
    activeProfileIndex > 0 ? navigationOrder[activeProfileIndex - 1] : null;
  const nextProfile =
    activeProfileIndex >= 0 && activeProfileIndex < navigationOrder.length - 1
      ? navigationOrder[activeProfileIndex + 1]
      : null;

  return (
    <div
      className="memorial-wall"
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      onWheel={handleWheel}
      role="application"
      aria-label="Memorial wall canvas"
    >
      <div
        className={`memorial-canvas ${isAutoPanning ? "is-auto" : ""}`}
        style={{
          width: `${canvas.width}px`,
          height: `${canvas.height}px`,
          transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
        }}
      >
        {layout.names.map((name) => (
          <NameElement
            key={name.id}
            name={name}
            isFocused={focusedNameId === name.id}
            isDimmed={focusedNameId && focusedNameId !== name.id}
            isHighlighted={
              name.id === linkedNameId ||
              name.id === hoveredId ||
              (searchQuery && searchMatchIds.has(name.id))
            }
            onActivate={() => {
              focusName(name);
              const profile = profileByName.get(name.rawText);
              if (profile) {
                navigateToProfile(profile.slug);
              }
            }}
            onBlur={clearFocus}
            onHover={setHoveredId}
          />
        ))}
        {layout.quotes.map((quote) => (
          <div
            key={quote.id}
            className={`quote-anchor ${
              quote.id === hoveredId || quote.id === linkedQuoteId ? "is-highlighted" : ""
            }`}
            style={{
              left: `${quote.x}px`,
              top: `${quote.y}px`,
              fontFamily:
                quote.fontFamily === "edict"
                  ? "var(--font-display)"
                  : quote.fontFamily === "american"
                    ? "var(--font-sans)"
                    : quote.fontFamily === "trio"
                      ? "var(--font-utility)"
                      : "var(--font-serif)",
              fontStyle: quote.style,
              fontSize: `${quote.size}px`,
              letterSpacing: `${quote.tracking}em`,
              lineHeight: `${quote.lineHeight}px`,
              opacity:
                quote.id === hoveredId || quote.id === linkedQuoteId
                  ? 1
                  : quote.opacity,
            }}
            onMouseEnter={() => setHoveredId(quote.id)}
            onMouseLeave={() => setHoveredId(null)}
            onClick={() => {
              const profile = profileByName.get(quote.attribution);
              if (profile) {
                navigateToProfile(profile.slug);
              }
            }}
            role="button"
            tabIndex={0}
            data-no-pan="true"
          >
            {quote.displayText}
          </div>
        ))}
      </div>

      <QuotePanel quote={focusedQuote} onClose={clearFocus} />

      {activeProfile && (
        <div className="profile-overlay" role="dialog" aria-modal="true">
          <button
            type="button"
            className="profile-close"
            onClick={() => navigateToProfile(null)}
          >
            ×
          </button>
          <div className="profile-content">
            <div className="profile-identity">
              <div className="profile-name">{activeProfile.name}</div>
              <div className="profile-role">{activeProfile.role}</div>
            </div>
            {activeProfile.photoUrl ? (
              <div className="profile-photo">
                <img src={activeProfile.photoUrl} alt={activeProfile.name} />
              </div>
            ) : (
              <div className="profile-photo profile-photo--empty" aria-hidden="true" />
            )}
            <div className="profile-action">{activeProfile.action}</div>
            {activeProfile.quote && (
              <div className="profile-quote">“{activeProfile.quote}”</div>
            )}
            <div className="profile-meta">
              {activeProfile.date && <span>{activeProfile.date}</span>}
              {activeProfile.source && <span>{activeProfile.source}</span>}
            </div>
          </div>
          <div className="profile-nav">
            {prevProfile && (
              <button
                type="button"
                className="profile-arrow"
                onClick={() => navigateToProfile(prevProfile.slug)}
              >
                ←
              </button>
            )}
            {nextProfile && (
              <button
                type="button"
                className="profile-arrow"
                onClick={() => navigateToProfile(nextProfile.slug)}
              >
                →
              </button>
            )}
          </div>
        </div>
      )}

      <div className={`search-overlay ${isSearchOpen ? "is-open" : ""}`}>
        <div className="search-panel">
          <div className="search-label">Jump to name</div>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(event) => {
              setSearchQuery(event.target.value);
              setActiveResultIndex(0);
            }}
            placeholder="Type a name..."
            className="search-input"
            aria-label="Search memorial names"
          />
          <div className="search-results">
            {limitedResults.length === 0 && searchQuery ? (
              <div className="search-empty">No matches</div>
            ) : (
              limitedResults.map((name, index) => (
                <button
                  key={name.id}
                  type="button"
                  className={`search-result ${
                    index === safeIndex ? "is-active" : ""
                  }`}
                  onClick={() => {
                    focusName(name);
                    const profile = profileByName.get(name.rawText);
                    if (profile) {
                      navigateToProfile(profile.slug);
                    }
                    setIsSearchOpen(false);
                    setSearchQuery("");
                  }}
                >
                  {name.rawText}
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
