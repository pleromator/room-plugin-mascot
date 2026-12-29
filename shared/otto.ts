// Otto, the Cloudroom cloud-octopus: deterministic, seed-varied SVG generator.
// Shared by the server (CLI export), the frontend (overlay + studio), and tests.
import { generatePixelOttoSvg } from "./otto-pixel.ts";
import { normalizeArmStates } from "./reactions.ts";

export const MOOD_IDS = ["idle", "working", "waiting", "happy", "error"] as const;
export type Mood = (typeof MOOD_IDS)[number];

export const MOOD_OVERRIDE_IDS = ["auto", ...MOOD_IDS] as const;
export type MoodOverride = (typeof MOOD_OVERRIDE_IDS)[number];

export const PALETTE_IDS = ["amber", "cyber", "cloud", "ink", "sunset", "matrix", "mono"] as const;
export type PaletteId = (typeof PALETTE_IDS)[number];

export const ART_STYLE_IDS = ["pixel", "vector"] as const;
export type ArtStyle = (typeof ART_STYLE_IDS)[number];

export const MOOD_LABELS: Record<Mood, string> = {
  idle: "a riposo",
  working: "al lavoro",
  waiting: "in attesa",
  happy: "contento",
  error: "stizzito",
};

export interface OttoPalette {
  id: PaletteId;
  label: string;
  ink: string;
  cloud: string;
  cloudShade: string;
  body: string;
  bodyShade: string;
  accent: string;
  bubble: string;
  /** Neon glow color for digital palettes. */
  glow?: string;
  highlight?: string;
  /** Subtle scanline color used by pixel-art palettes. */
  scan?: string;
  fx?: "cyber" | "pixel";
}

export const PALETTES: Record<PaletteId, OttoPalette> = {
  amber: {
    id: "amber",
    label: "Ambra Pixel",
    ink: "#ffbd45",
    cloud: "#2a230f",
    cloudShade: "#0a0b05",
    body: "#ffac24",
    bodyShade: "#d86005",
    accent: "#ff9519",
    bubble: "#ffbd45",
    glow: "#ffbd45",
    highlight: "#ffe7a3",
    scan: "#1f1a0b",
    fx: "pixel",
  },
  cyber: {
    id: "cyber",
    label: "Cyber Neon",
    ink: "#22d3ee",
    cloud: "#0b1220",
    cloudShade: "#020617",
    body: "#e879f9",
    bodyShade: "#a21caf",
    accent: "#f472b6",
    bubble: "#22d3ee",
    glow: "#22d3ee",
    highlight: "#38bdf8",
    fx: "cyber",
  },
  cloud: {
    id: "cloud",
    label: "Nuvola",
    ink: "#1e293b",
    cloud: "#ffffff",
    cloudShade: "#dbeafe",
    body: "#7dd3fc",
    bodyShade: "#0284c7",
    accent: "#f472b6",
    bubble: "#38bdf8",
  },
  ink: {
    id: "ink",
    label: "Inchiostro",
    ink: "#171717",
    cloud: "#fafafa",
    cloudShade: "#e4e4e7",
    body: "#a78bfa",
    bodyShade: "#7c3aed",
    accent: "#f59e0b",
    bubble: "#8b5cf6",
  },
  sunset: {
    id: "sunset",
    label: "Tramonto",
    ink: "#3b1d2e",
    cloud: "#fff7ed",
    cloudShade: "#fed7aa",
    body: "#fb7185",
    bodyShade: "#e11d48",
    accent: "#fbbf24",
    bubble: "#f97316",
  },
  matrix: {
    id: "matrix",
    label: "Matrix",
    ink: "#052e16",
    cloud: "#f0fdf4",
    cloudShade: "#bbf7d0",
    body: "#4ade80",
    bodyShade: "#16a34a",
    accent: "#a3e635",
    bubble: "#22c55e",
  },
  mono: {
    id: "mono",
    label: "Monocromo",
    ink: "#18181b",
    cloud: "#fafafa",
    cloudShade: "#e4e4e7",
    body: "#d4d4d8",
    bodyShade: "#a1a1aa",
    accent: "#71717a",
    bubble: "#52525b",
  },
};

export interface OttoOptions {
  seed?: string;
  palette?: PaletteId | string;
  mood?: Mood | string;
  animated?: boolean;
  size?: number | string;
  /** Rendering style. Omitted or "auto" keeps the palette's legacy style. */
  style?: ArtStyle | "auto";
  /** Optional per-arm moods (8 slots) so each arm can follow a live thread. */
  arms?: unknown;
  /** Optional background fill behind Otto (transparent when omitted). */
  background?: string | null;
  /** Optional suffix to keep SVG element ids unique when embedding many copies. */
  uid?: string;
}

export function normalizeSeed(value: unknown): string {
  const text = typeof value === "string" ? value.trim() : "";
  return text.length > 0 ? text.slice(0, 64) : "otto";
}

export function normalizePalette(value: unknown): PaletteId {
  return typeof value === "string" && (PALETTE_IDS as readonly string[]).includes(value)
    ? (value as PaletteId)
    : "amber";
}

export function normalizeMood(value: unknown): Mood {
  return typeof value === "string" && (MOOD_IDS as readonly string[]).includes(value)
    ? (value as Mood)
    : "idle";
}

export function normalizeMoodOverride(value: unknown): MoodOverride {
  return typeof value === "string" && (MOOD_OVERRIDE_IDS as readonly string[]).includes(value)
    ? (value as MoodOverride)
    : "auto";
}

export function normalizeArtStyle(value: unknown): ArtStyle {
  return value === "vector" ? "vector" : "pixel";
}

function hashString(value: string): number {
  let hash = 2166136261 >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

interface Point {
  x: number;
  y: number;
}

function cubicAt(t: number, p0: Point, p1: Point, p2: Point, p3: Point): Point {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const c = 3 * mt * t * t;
  const d = t * t * t;
  return {
    x: a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    y: a * p0.y + b * p1.y + c * p2.y + d * p3.y,
  };
}

function starPath(cx: number, cy: number, outer: number, inner = outer * 0.38): string {
  const points: string[] = [];
  for (let index = 0; index < 8; index += 1) {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = -Math.PI / 2 + (index * Math.PI) / 4;
    points.push(`${round(cx + Math.cos(angle) * radius)} ${round(cy + Math.sin(angle) * radius)}`);
  }
  return `M ${points.join(" L ")} Z`;
}

export function generateOttoSvg(options: OttoOptions = {}): string {
  const seed = normalizeSeed(options.seed);
  const palette = PALETTES[normalizePalette(options.palette)];
  const mood = normalizeMood(options.mood);
  const animated = options.animated !== false;
  const size = options.size ?? 240;
  const uidBase = hashString(`${seed}|${palette.id}|${mood}|${options.uid ?? ""}`).toString(36);
  const id = (name: string) => `otto-${name}-${uidBase}`;
  const rng = mulberry32(hashString(seed));
  const jitter = (amount: number) => (rng() * 2 - 1) * amount;
  const title = `Otto, polpo-nuvola — ${MOOD_LABELS[mood]} (${seed})`;
  const widthAttr = typeof size === "number" ? String(size) : size;
  const artStyle: ArtStyle =
    options.style === "pixel" || options.style === "vector"
      ? options.style
      : palette.fx === "pixel"
        ? "pixel"
        : "vector";
  if (artStyle === "pixel") {
    return generatePixelOttoSvg({
      seed,
      mood,
      palette,
      animated,
      widthAttr,
      title,
      uidBase,
      arms: options.arms,
      background: options.background,
    });
  }
  const armsInput = normalizeArmStates(options.arms);
  const backgroundSvg = options.background
    ? `<rect width="240" height="240" fill="${escapeXml(options.background)}"/>`
    : "";
  const cyber = palette.fx === "cyber";
  const glow = palette.glow ?? palette.ink;
  const glowAttr = cyber ? ` filter="url(#${id("glow")})"` : "";

  // Seeded shape traits: every seed is recognizably Otto, but none is identical.
  const puffs = [
    { cx: 120 + jitter(1.2), cy: 108 + jitter(1.2), r: 53 + jitter(1.5) },
    { cx: 74 + jitter(2), cy: 108 + jitter(2), r: 28 + jitter(1.5) },
    { cx: 166 + jitter(2), cy: 108 + jitter(2), r: 28 + jitter(1.5) },
    { cx: 96 + jitter(1.6), cy: 78 + jitter(1.6), r: 27 + jitter(1.5) },
    { cx: 144 + jitter(1.6), cy: 78 + jitter(1.6), r: 27 + jitter(1.5) },
    { cx: 120 + jitter(1.6), cy: 69 + jitter(1.6), r: 34 + jitter(1.5) },
  ];
  const eyeGap = 15.5 + rng() * 2.5;
  const eyeW = 20 + rng() * 2;
  const eyeH = 25 + rng() * 2;
  const eyeY = 108 + jitter(0.8);
  const cursorH = 12 + rng() * 3;
  const cursorDx = (rng() * 2 - 1) * 1.2;
  const blushRx = 6 + rng() * 1.5;
  const armSpreadScale = 0.92 + rng() * 0.14;
  const accessory = Math.floor(rng() * 4);
  const armTraits = Array.from({ length: 8 }, () => ({
    dx: jitter(1.8),
    curl: jitter(4),
    length: jitter(6),
    cp1: jitter(3),
    cp2: jitter(4),
    curlDir: rng() < 0.5 ? -1 : 1,
  }));

  const spreads = [-84, -59, -35, -15, 15, 35, 59, 84];

  const armsSvg = spreads
    .map((spread, index) => {
      const trait = armTraits[index];
      const bx = 120 + (index - 3.5) * 15 + trait.dx;
      const by = 130 + trait.dx * 0.4;
      const perArmState = armsInput ? (armsInput[index] ?? "idle") : null;
      const armMood = perArmState ?? mood;
      const raised = armsInput ? armMood === "waiting" : mood === "waiting" && index === 6;
      const armRotations = perArmState
        ? armMood === "working"
          ? 3.4
          : armMood === "happy"
            ? 3
            : armMood === "error"
              ? 0.8
              : raised
                ? 3
                : 1.2
        : mood === "working"
          ? 3.4
          : mood === "happy"
            ? 3
            : mood === "error"
              ? 0.8
              : 1.2;
      const armDuration = perArmState
        ? armMood === "working"
          ? 1.3
          : armMood === "happy"
            ? 0.95
            : armMood === "error"
              ? 4.4
              : raised
                ? 0.9
                : 3.6
        : mood === "working"
          ? 1.3
          : mood === "happy"
            ? 0.95
            : mood === "error"
              ? 4.4
              : 3.6;
      let tipX = 120 + spread * armSpreadScale + trait.dx * 0.8;
      let tipY =
        197 - Math.abs(spread) * 0.15 + (index % 2 === 0 ? -2 : 2) + trait.curl * 0.7 + trait.length;
      if (raised) {
        // One arm raised: Otto is waving for attention.
        tipX = 190;
        tipY = 162;
      }
      const cp1: Point = {
        x: bx + (tipX - bx) * 0.14 + trait.cp1,
        y: by + (raised ? 22 : 34) + trait.cp1,
      };
      const cp2: Point = {
        x: tipX - (tipX - bx) * 0.32 + trait.cp2,
        y: tipY - (raised ? 12 : 30) + trait.cp2 * 0.4,
      };
      const p0: Point = { x: bx, y: by };
      const p3: Point = { x: tipX, y: tipY };
      // Smooth curl: continue the incoming tangent, then turn 90 degrees.
      const tangentX = p3.x - cp2.x;
      const tangentY = p3.y - cp2.y;
      const tangentLength = Math.hypot(tangentX, tangentY) || 1;
      const ux = tangentX / tangentLength;
      const uy = tangentY / tangentLength;
      const curlLength = raised ? 12 : 11;
      const curlDir = raised ? 1 : trait.curlDir;
      const turnX = curlDir === 1 ? -uy : uy;
      const turnY = curlDir === 1 ? ux : -ux;
      const curlCtrlX = p3.x + ux * curlLength;
      const curlCtrlY = p3.y + uy * curlLength;
      const curlEndX = p3.x + ux * curlLength * 1.15 + turnX * curlLength * 1.05;
      const curlEndY = p3.y + uy * curlLength * 1.15 + turnY * curlLength * 1.05;
      const path = `M ${round(p0.x)} ${round(p0.y)} C ${round(cp1.x)} ${round(cp1.y)}, ${round(cp2.x)} ${round(cp2.y)}, ${round(p3.x)} ${round(p3.y)} Q ${round(curlCtrlX)} ${round(curlCtrlY)} ${round(curlEndX)} ${round(curlEndY)}`;
      const suckerColor = cyber ? glow : palette.cloud;
      const suckers = [0.66, 0.8]
        .map((t) => {
          const point = cubicAt(t, p0, cp1, cp2, p3);
          return `<circle cx="${round(point.x)}" cy="${round(point.y)}" r="1.8" fill="${suckerColor}" opacity=".86"/>`;
        })
        .join("");
      const delay = Math.abs(jitter(1)).toFixed(2);
      const outlineWidth = index % 2 === 0 ? 19.5 : 20.5;
      const bodyWidth = index % 2 === 0 ? 13.5 : 14.5;
      return `<g class="${animated ? id("arm") : ""}" style="--r:${armRotations}deg;animation-duration:${armDuration}s;animation-delay:-${delay}s">
      <path d="${path}" fill="none" stroke="${palette.ink}" stroke-width="${outlineWidth}" stroke-linecap="round"${glowAttr}/>
      <path d="${path}" fill="none" stroke="${palette.body}" stroke-width="${bodyWidth}" stroke-linecap="round"/>
      ${suckers}
    </g>`;
    })
    .join("\n    ");

  const cloudCircles = puffs
    .map((puff) => `<circle cx="${round(puff.cx)}" cy="${round(puff.cy)}" r="${round(puff.r)}"/>`)
    .join("");
  const cloudClipCircles = puffs
    .map((puff) => `<circle cx="${round(puff.cx)}" cy="${round(puff.cy)}" r="${round(puff.r)}"/>`)
    .join("");

  const leftEyeX = 120 - eyeGap;
  const rightEyeX = 120 + eyeGap;
  const eyeTop = eyeY - eyeH / 2;

  let eyesSvg: string;
  let browsSvg = "";
  let sweatSvg = "";
  if (mood === "happy") {
    const arc = (cx: number) =>
      `<path d="M ${round(cx - 11)} ${round(eyeY + 3)} Q ${round(cx)} ${round(eyeY - 12)} ${round(cx + 11)} ${round(eyeY + 3)}" fill="none" stroke="${palette.ink}" stroke-width="6" stroke-linecap="round"/>`;
    eyesSvg = `${arc(leftEyeX)}${arc(rightEyeX)}`;
  } else if (mood === "idle") {
    // Resting: eyes gently closed.
    const arc = (cx: number) =>
      `<path d="M ${round(cx - 9.5)} ${round(eyeY - 4)} Q ${round(cx)} ${round(eyeY + 8)} ${round(cx + 9.5)} ${round(eyeY - 4)}" fill="none" stroke="${palette.ink}" stroke-width="6" stroke-linecap="round"/>`;
    eyesSvg = `${arc(leftEyeX)}${arc(rightEyeX)}`;
  } else if (mood === "error") {
    const cross = (cx: number) =>
      `<path d="M ${round(cx - 8.5)} ${round(eyeY - 8.5)} L ${round(cx + 8.5)} ${round(eyeY + 8.5)} M ${round(cx + 8.5)} ${round(eyeY - 8.5)} L ${round(cx - 8.5)} ${round(eyeY + 8.5)}" fill="none" stroke="${palette.ink}" stroke-width="5.5" stroke-linecap="round"/>`;
    eyesSvg = `${cross(leftEyeX)}${cross(rightEyeX)}`;
    sweatSvg = `<path d="M 57 74 C 52 82 52 87 57 88 C 62 87 62 82 57 74 Z" fill="${palette.bubble}" stroke="${palette.ink}" stroke-width="2.5" stroke-linejoin="round" opacity=".95"/>`;
  } else {
    const eyeBox = (cx: number) =>
      `<rect x="${round(cx - eyeW / 2)}" y="${round(eyeTop)}" width="${round(eyeW)}" height="${round(eyeH)}" rx="9" fill="${palette.ink}"/>
      <rect class="${animated ? id("cursor") : ""}" x="${round(cx + cursorDx - 2)}" y="${round(eyeY - cursorH / 2)}" width="4" height="${round(cursorH)}" rx="2" fill="${palette.cloud}"/>`;
    eyesSvg = `${eyeBox(leftEyeX)}${eyeBox(rightEyeX)}`;
    if (mood === "working") {
      browsSvg = `<path d="M ${round(leftEyeX - 11)} ${round(eyeTop - 7)} L ${round(leftEyeX + 9)} ${round(eyeTop - 2)} M ${round(rightEyeX + 11)} ${round(eyeTop - 7)} L ${round(rightEyeX - 9)} ${round(eyeTop - 2)}" fill="none" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round"/>`;
    } else if (mood === "waiting") {
      browsSvg = `<path d="M ${round(leftEyeX - 10)} ${round(eyeTop - 8)} Q ${round(leftEyeX)} ${round(eyeTop - 14)} ${round(leftEyeX + 10)} ${round(eyeTop - 8)} M ${round(rightEyeX - 10)} ${round(eyeTop - 8)} Q ${round(rightEyeX)} ${round(eyeTop - 14)} ${round(rightEyeX + 10)} ${round(eyeTop - 8)}" fill="none" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round"/>`;
    }
  }

  let mouthSvg: string;
  if (mood === "happy") {
    mouthSvg = `<path d="M 110 ${round(eyeY + 17)} Q 120 ${round(eyeY + 31)} 130 ${round(eyeY + 17)} Z" fill="${palette.ink}"/>`;
  } else if (mood === "waiting") {
    mouthSvg = `<ellipse cx="120" cy="${round(eyeY + 22)}" rx="4" ry="5" fill="${palette.ink}"/>`;
  } else if (mood === "error") {
    mouthSvg = `<path d="M 112 ${round(eyeY + 23)} q 4 -5 8 0 t 8 0" fill="none" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round"/>`;
  } else if (mood === "working") {
    mouthSvg = `<path d="M 114 ${round(eyeY + 21)} Q 120 ${round(eyeY + 18)} 126 ${round(eyeY + 21)}" fill="none" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round"/>`;
  } else {
    mouthSvg = `<path d="M 113 ${round(eyeY + 20)} Q 120 ${round(eyeY + 26)} 127 ${round(eyeY + 20)}" fill="none" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round"/>`;
  }

  const blushSvg = `<ellipse cx="${round(leftEyeX - 11)}" cy="${round(eyeY + 17)}" rx="${round(blushRx)}" ry="3.6" fill="${palette.accent}" opacity=".55"/>
    <ellipse cx="${round(rightEyeX + 11)}" cy="${round(eyeY + 17)}" rx="${round(blushRx)}" ry="3.6" fill="${palette.accent}" opacity=".55"/>`;

  let accessorySvg = "";
  if (accessory === 0) {
    // Sprout on top of the cloud.
    accessorySvg = `<g>
      <path d="M 120 33 C 119 26 117 21 113 16" fill="none" stroke="${palette.ink}" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M 114 21 C 104 20 99 14 99 8 C 108 8 114 12 114 21 Z" fill="${palette.body}" stroke="${palette.ink}" stroke-width="3.5" stroke-linejoin="round"/>
      <path d="M 114 24 C 117 15 125 12 132 13 C 131 20 124 25 114 24 Z" fill="${palette.bodyShade}" stroke="${palette.ink}" stroke-width="3.5" stroke-linejoin="round"/>
    </g>`;
  } else if (accessory === 1) {
    // Star patch.
    accessorySvg = `<path d="${starPath(158, 72, 9)}" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="3.2" stroke-linejoin="round"/>`;
  } else if (accessory === 2) {
    // Freckle spots.
    accessorySvg = `<g fill="${palette.accent}" opacity=".7">
      <circle cx="70" cy="92" r="3.4"/><circle cx="78" cy="83" r="2.4"/><circle cx="65" cy="102" r="2.2"/>
    </g>`;
  }

  let decorSvg = "";
  const float = animated ? id("float") : "";
  const floatStyle = (delay: string) => `animation-delay:-${delay}s`;
  if (mood === "idle") {
    decorSvg = `<g class="${float}" style="${floatStyle("1.2")}" fill="${palette.ink}" opacity=".55" font-family="ui-rounded, ui-sans-serif, system-ui, sans-serif" font-weight="800">
      <text x="182" y="70" font-size="15">z</text>
      <text x="195" y="54" font-size="19">z</text>
      <text x="208" y="36" font-size="13">z</text>
    </g>`;
  } else if (mood === "working") {
    decorSvg = `<g class="${float}" style="${floatStyle("0.9")}">
      <rect x="164" y="20" width="56" height="36" rx="11" fill="${palette.ink}"/>
      <path d="M 172 56 L 178 64 L 182 56 Z" fill="${palette.ink}"/>
      <text x="192" y="44" text-anchor="middle" fill="${palette.cloud}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="17" font-weight="700">&gt;_</text>
    </g>`;
  } else if (mood === "waiting") {
    decorSvg = `<g class="${float}" style="${floatStyle("1.6")}">
      <text x="187" y="56" text-anchor="middle" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="3" stroke-linejoin="round" paint-order="stroke" font-family="ui-rounded, ui-sans-serif, system-ui, sans-serif" font-size="42" font-weight="900">?</text>
    </g>`;
  } else if (mood === "happy") {
    const spark = (cx: number, cy: number, radius: number, delay: string) =>
      `<path class="${animated ? id("twinkle") : ""}" style="animation-delay:-${delay}s" d="${starPath(cx, cy, radius)}" fill="${palette.accent}"/>`;
    decorSvg = `<g>
      ${spark(46, 52, 9, "0.2")}
      ${spark(196, 44, 10, "0.8")}
      ${spark(190, 74, 6.5, "1.3")}
      <g class="${float}" style="${floatStyle("0.5")}">
        <circle cx="186" cy="34" r="15" fill="${palette.ink}"/>
        <path d="M 179 34 l 5 5 l 9 -10" fill="none" stroke="${palette.cloud}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>`;
  } else if (mood === "error") {
    decorSvg = `<g class="${float}" style="${floatStyle("0.7")}">
      <text x="187" y="58" text-anchor="middle" fill="#ef4444" stroke="${palette.ink}" stroke-width="2.5" stroke-linejoin="round" paint-order="stroke" font-family="ui-rounded, ui-sans-serif, system-ui, sans-serif" font-size="42" font-weight="900">!</text>
    </g>`;
  }

  const antennaSvg = cyber
    ? `<g${glowAttr}>
      <path d="M 88 58 L 67 29" fill="none" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round"/>
      <circle class="${animated ? id("pulse") : ""}" cx="67" cy="29" r="4.6" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="2"/>
    </g>`
    : "";
  const scanSvg = cyber
    ? `<g clip-path="url(#${id("cloud-clip")})">
      <rect x="35" y="20" width="170" height="170" fill="url(#${id("scan-pattern")})"/>
      <rect class="${animated ? id("scan") : ""}" x="36" y="18" width="168" height="7" fill="${glow}" opacity=".22"/>
    </g>`
    : "";
  const glitchSvg = cyber
    ? `<g class="${animated ? id("glitch") : ""}">
      <rect x="24" y="78" width="7" height="7" fill="${palette.accent}" opacity=".9"/>
      <rect x="34" y="70" width="15" height="3" fill="${glow}" opacity=".75"/>
      <rect x="207" y="122" width="6" height="6" fill="${glow}" opacity=".8"/>
      <rect x="191" y="148" width="19" height="3" fill="${palette.accent}" opacity=".7"/>
      <rect x="35" y="166" width="5" height="5" fill="${glow}" opacity=".65"/>
      <rect x="198" y="54" width="4" height="12" fill="${palette.accent}" opacity=".55"/>
    </g>`
    : "";
  const cyberCss = cyber
    ? `
    .${id("scan")} { animation: ${id("scan-anim")} 4.4s linear infinite; }
    .${id("pulse")} { animation: ${id("pulse-anim")} 2.2s ease-in-out infinite; }
    .${id("glitch")} { animation: ${id("glitch-anim")} 4.8s steps(1, end) infinite; }
    @keyframes ${id("scan-anim")} { 0% { transform: translateY(0); } 100% { transform: translateY(142px); } }
    @keyframes ${id("pulse-anim")} { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
    @keyframes ${id("glitch-anim")} { 0%, 84%, 100% { opacity: 1; } 86% { opacity: 0.25; } 88% { opacity: 0.9; } 90% { opacity: 0.35; } 92% { opacity: 1; } }`
    : "";
  const style = animated
    ? `<style>
    .${id("cursor")} { animation: ${id("blink")} 5.2s infinite; }
    .${id("arm")} { transform-box: view-box; animation-name: ${id("sway")}; animation-timing-function: ease-in-out; animation-iteration-count: infinite; }
    .${id("breathe")} { transform-box: view-box; transform-origin: 120px 130px; animation: ${id("breathe")} 4.6s ease-in-out infinite; }
    .${id("float")} { animation: ${id("float")} 3.6s ease-in-out infinite; }
    .${id("twinkle")} { transform-box: fill-box; transform-origin: center; animation: ${id("twinkle")} 1.8s ease-in-out infinite; }${cyberCss}
    @keyframes ${id("blink")} { 0%, 42%, 46%, 88%, 92%, 100% { opacity: 1; } 44%, 90% { opacity: 0; } }
    @keyframes ${id("sway")} { 0%, 100% { transform: rotate(calc(var(--r) * -1)); } 50% { transform: rotate(var(--r)); } }
    @keyframes ${id("breathe")} { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.015); } }
    @keyframes ${id("float")} { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
    @keyframes ${id("twinkle")} { 0%, 100% { transform: scale(0.85); opacity: 0.75; } 50% { transform: scale(1.1); opacity: 1; } }
    @media (prefers-reduced-motion: reduce) {
      .${id("cursor")}, .${id("arm")}, .${id("breathe")}, .${id("float")}, .${id("twinkle")}, .${id("scan")}, .${id("pulse")}, .${id("glitch")} { animation: none !important; }
    }
  </style>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${escapeXml(widthAttr)}" height="${escapeXml(widthAttr)}" viewBox="0 0 240 240" role="img" aria-label="${escapeXml(title)}">
  <title>${escapeXml(title)}</title>
  ${style}
  <defs>
    <clipPath id="${id("cloud-clip")}">${cloudClipCircles}</clipPath>${
      cyber
        ? `
    <filter id="${id("glow")}" x="-45%" y="-45%" width="190%" height="190%">
      <feGaussianBlur stdDeviation="2.4" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <pattern id="${id("scan-pattern")}" width="6" height="6" patternUnits="userSpaceOnUse">
      <rect width="6" height="1" fill="${glow}" opacity=".16"/>
    </pattern>`
        : ""
    }
  </defs>
  ${backgroundSvg}
  <ellipse cx="120" cy="212" rx="66" ry="7.5" fill="${cyber ? "#000000" : palette.ink}" opacity="${cyber ? ".28" : ".12"}"/>
  ${
    cyber
      ? `<g>
    <ellipse cx="120" cy="213" rx="66" ry="8" fill="none" stroke="${glow}" stroke-width="1.5" opacity=".5"${glowAttr}/>
    <ellipse cx="120" cy="213" rx="82" ry="12" fill="none" stroke="${glow}" stroke-width="1" stroke-dasharray="3 6" opacity=".28"/>
  </g>`
      : ""
  }
  <g>
    ${armsSvg}
  </g>
  <g class="${animated ? id("breathe") : ""}">
    <g fill="${palette.cloud}" stroke="${palette.ink}" stroke-width="8" stroke-linejoin="round"${glowAttr}>${cloudCircles}</g>
    <g fill="${palette.cloud}">${cloudCircles}</g>
    <g clip-path="url(#${id("cloud-clip")})">
      <ellipse cx="120" cy="145" rx="72" ry="18" fill="${palette.cloudShade}" opacity=".85"/>
      <ellipse cx="88" cy="84" rx="24" ry="11" fill="${palette.highlight ?? "#ffffff"}" opacity="${cyber ? ".26" : ".45"}" transform="rotate(-24 88 84)"/>
    </g>
    ${accessorySvg}
    ${antennaSvg}
    ${blushSvg}
    ${eyesSvg}
    ${browsSvg}
    ${sweatSvg}
    ${mouthSvg}
    ${scanSvg}
    ${decorSvg}
  </g>
  ${glitchSvg}
</svg>`;
}

export const OTTO_SHEET_WIDTH = 720;
export const OTTO_SHEET_HEIGHT = 480;

export interface OttoSheetOptions extends Omit<OttoOptions, "mood"> {
  animated?: boolean;
}

/** 3x2 sprite sheet with all five moods, for avatar packs and previews. */
export function generateOttoSheetSvg(options: OttoSheetOptions = {}): string {
  const seed = normalizeSeed(options.seed);
  const paletteId = normalizePalette(options.palette);
  const palette = PALETTES[paletteId];
  const width = OTTO_SHEET_WIDTH;
  const height = OTTO_SHEET_HEIGHT;
  const cells = MOOD_IDS.map((mood, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const tile = generateOttoSvg({
      seed,
      palette: paletteId,
      style: options.style,
      mood,
      animated: options.animated === true,
      size: 240,
      uid: `sheet-${mood}-${options.uid ?? ""}`,
    });
    return `<g transform="translate(${col * 240} ${row * 240})">${tile}</g>`;
  }).join("\n");
  const background = options.background
    ? `<rect width="${width}" height="${height}" fill="${escapeXml(options.background)}"/>`
    : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Otto — ${escapeXml(palette.label)}">${background}${cells}</svg>`;
}
