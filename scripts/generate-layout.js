const fs = require("fs");
const path = require("path");

const SEED = 20260120;

const GRID = {
  columns: 6,
  marginX: 90,
  marginY: 80,
  gutter: 24,
  columnWidth: 220,
  lineHeight: 24,
};

const SIZE_TIERS = [
  { size: 14, weight: 0.28 },
  { size: 16, weight: 0.32 },
  { size: 18, weight: 0.22 },
  { size: 22, weight: 0.18 },
];

const ROLE_WEIGHTS = [
  { value: "serif", weight: 0.7 },
  { value: "serifItalic", weight: 0.12 },
  { value: "display", weight: 0.08 },
  { value: "sansCaps", weight: 0.07 },
  { value: "utility", weight: 0.03 },
];

const ROLE_SETTINGS = {
  serif: {
    fontFamily: "chap",
    weight: 400,
    style: "normal",
    tracking: -0.01,
  },
  serifItalic: {
    fontFamily: "chap",
    weight: 400,
    style: "italic",
    tracking: -0.01,
  },
  display: {
    fontFamily: "edict",
    weight: 400,
    style: "normal",
    tracking: -0.02,
  },
  sansCaps: {
    fontFamily: "american",
    weight: 500,
    style: "normal",
    tracking: 0.08,
  },
  utility: {
    fontFamily: "trio",
    weight: 400,
    style: "normal",
    tracking: 0.06,
  },
};

const STACK_RATE = 0.14;
const REST_INTERVAL = 28;
const QUOTE_MAX_CHARS = 38;

function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(SEED);

function weightedPick(items) {
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  const target = rand() * total;
  let cumulative = 0;
  for (const item of items) {
    cumulative += item.weight;
    if (target <= cumulative) {
      return item.value;
    }
  }
  return items[items.length - 1].value;
}

function wrapText(text, maxChars) {
  const words = text.split(" ");
  const lines = [];
  let line = "";
  words.forEach((word) => {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines;
}

function splitName(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length < 2) return { first: name, last: "" };
  return { first: parts.slice(0, -1).join(" "), last: parts[parts.length - 1] };
}

function buildNameEntry(name, index, quotesByAttribution) {
  const role = weightedPick(ROLE_WEIGHTS);
  const settings = ROLE_SETTINGS[role];
  const size = weightedPick(SIZE_TIERS);
  const shouldStack = rand() < STACK_RATE && name.split(" ").length > 1;
  const { first, last } = splitName(name);
  const rawText = name;
  const displayBase = role === "sansCaps" ? rawText.toUpperCase() : rawText;
  const lines = shouldStack && last
    ? [first, last]
    : [displayBase];
  const displayText =
    role === "sansCaps"
      ? lines.map((line) => line.toUpperCase()).join("\n")
      : lines.join("\n");

  const quote = quotesByAttribution.get(rawText);

  return {
    kind: "name",
    id: `name-${index + 1}`,
    rawText,
    displayText,
    lines,
    fontFamily: settings.fontFamily,
    size,
    weight: settings.weight,
    tracking: settings.tracking,
    opacity: 0.7 + rand() * 0.3,
    style: settings.style,
    lineHeight: GRID.lineHeight,
    quoteId: quote ? quote.id : null,
  };
}

function buildQuoteEntry(quote, index) {
  const quoted = `“${quote.quote}”`;
  const lines = wrapText(quoted, QUOTE_MAX_CHARS);
  return {
    kind: "quote",
    id: quote.id,
    quote: quote.quote,
    attribution: quote.attribution,
    role: quote.role,
    context: quote.context,
    rawText: quote.quote,
    displayText: lines.join("\n"),
    lines,
    fontFamily: "chap",
    size: 14,
    weight: 400,
    tracking: -0.01,
    opacity: 0.65,
    style: "italic",
    lineHeight: GRID.lineHeight,
  };
}

function computeTotalLines(entries) {
  let total = 0;
  entries.forEach((entry, index) => {
    total += entry.lines.length;
    if ((index + 1) % REST_INTERVAL === 0) {
      total += 1;
    }
  });
  return total;
}

function placeEntries(entries) {
  const totalLines = computeTotalLines(entries);
  const rowsPerColumn = Math.ceil(totalLines / GRID.columns);
  const canvasWidth =
    GRID.marginX * 2 +
    GRID.columns * GRID.columnWidth +
    (GRID.columns - 1) * GRID.gutter;
  const canvasHeight = GRID.marginY * 2 + rowsPerColumn * GRID.lineHeight;

  const placedNames = [];
  const placedQuotes = [];
  let col = 0;
  let lineCursor = 0;

  entries.forEach((entry, index) => {
    if (lineCursor + entry.lines.length > rowsPerColumn) {
      col += 1;
      lineCursor = 0;
    }
    const x = GRID.marginX + col * (GRID.columnWidth + GRID.gutter);
    const y = GRID.marginY + lineCursor * GRID.lineHeight;

    const placedEntry = {
      ...entry,
      x,
      y,
    };

    if (entry.kind === "name") {
      placedNames.push(placedEntry);
    } else {
      placedQuotes.push(placedEntry);
    }

    lineCursor += entry.lines.length;
    if ((index + 1) % REST_INTERVAL === 0) {
      lineCursor += 1;
    }
  });

  return {
    canvasWidth,
    canvasHeight,
    names: placedNames,
    quotes: placedQuotes,
  };
}

function main() {
  const inputPath = path.resolve(__dirname, "../../registry_names_and_quotes.json");
  const outputPath = path.resolve(__dirname, "../src/data/memorial_layout.json");

  const source = JSON.parse(fs.readFileSync(inputPath, "utf8"));
  const names = source.allNames || [];
  const quotes = (source.powerfulQuotes || []).map((quote, index) => ({
    id: `quote-${index + 1}`,
    ...quote,
  }));

  const quotesByAttribution = new Map(
    quotes.map((quote) => [quote.attribution, quote])
  );
  const entries = [];

  names.forEach((name, index) => {
    const entry = buildNameEntry(name, index, quotesByAttribution);
    entries.push(entry);
    const quote = quotesByAttribution.get(name);
    if (quote) {
      entries.push(buildQuoteEntry(quote, index));
    }
  });

  const placement = placeEntries(entries);

  const output = {
    metadata: {
      title: source.metadata?.title || "Memorial Wall",
      source: source.metadata?.source || "registry_names_and_quotes.json",
      totalNames: names.length,
      totalQuotes: quotes.length,
      generatedAt: new Date().toISOString(),
    },
    canvas: {
      width: placement.canvasWidth,
      height: placement.canvasHeight,
      columns: GRID.columns,
      columnWidth: GRID.columnWidth,
      gutter: GRID.gutter,
      lineHeight: GRID.lineHeight,
    },
    fonts: {
      serif: "Chap Trial",
      display: "Edict Display Trial",
      sans: "Test American Grotesk",
      utility: "Trio Grotesk Trial",
    },
    names: placement.names.map((item) => ({
      id: item.id,
      rawText: item.rawText,
      displayText: item.displayText,
      x: Math.round(item.x),
      y: Math.round(item.y),
      fontFamily: item.fontFamily,
      size: item.size,
      weight: item.weight,
      tracking: item.tracking,
      opacity: Number(item.opacity.toFixed(2)),
      style: item.style,
      lineHeight: item.lineHeight,
      quoteId: item.quoteId,
    })),
    quotes: placement.quotes.map((item) => ({
      id: item.id,
      quote: item.quote,
      attribution: item.attribution,
      role: item.role,
      context: item.context,
      displayText: item.displayText,
      x: Math.round(item.x),
      y: Math.round(item.y),
      fontFamily: item.fontFamily,
      size: item.size,
      weight: item.weight,
      tracking: item.tracking,
      opacity: Number(item.opacity.toFixed(2)),
      style: item.style,
      lineHeight: item.lineHeight,
    })),
  };

  fs.writeFileSync(outputPath, JSON.stringify(output, null, 2), "utf8");
  console.log(`Layout written to ${outputPath}`);
}

main();
