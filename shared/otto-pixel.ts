// Otto, pixel-art edition: chunky 48x48 grid sprite rendered as crisp SVG rects.
// Used when the active palette has fx: "pixel" (Ambra Pixel).
import type { Mood, OttoPalette } from "./otto.ts";

export interface PixelOttoArgs {
  seed: string;
  mood: Mood;
  palette: OttoPalette;
  animated: boolean;
  widthAttr: string;
  title: string;
  uidBase: string;
  arms?: unknown;
  background?: string | null;
}

const N = 48;
const CELL = 5;

type Grid = (string | null)[][];
interface Point {
  x: number;
  y: number;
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

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function newGrid(): Grid {
  return Array.from({ length: N }, () => Array<string | null>(N).fill(null));
}

function setCell(grid: Grid, x: number, y: number, color: string): void {
  if (x >= 0 && x < N && y >= 0 && y < N) grid[y][x] = color;
}

function fillRect(grid: Grid, x: number, y: number, w: number, h: number, color: string): void {
  for (let dy = 0; dy < h; dy += 1) {
    for (let dx = 0; dx < w; dx += 1) setCell(grid, x + dx, y + dy, color);
  }
}

function paintPoints(grid: Grid, points: ReadonlyArray<readonly [number, number]>, color: string): void {
  for (const [x, y] of points) setCell(grid, x, y, color);
}

function paintGlyph(grid: Grid, x: number, y: number, rows: readonly string[], color: string): void {
  rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx += 1) {
      if (row[dx] === "1") setCell(grid, x + dx, y + dy, color);
    }
  });
}

/** Merge horizontal runs into compact per-color SVG paths. */
function gridPaths(grid: Grid): string {
  const byColor = new Map<string, string[]>();
  for (let y = 0; y < N; y += 1) {
    let x = 0;
    while (x < N) {
      const color = grid[y][x];
      if (!color) {
        x += 1;
        continue;
      }
      let width = 1;
      while (x + width < N && grid[y][x + width] === color) width += 1;
      const subs = byColor.get(color) ?? [];
      subs.push(`M${x * CELL} ${y * CELL}h${width * CELL}v${CELL}h-${width * CELL}z`);
      byColor.set(color, subs);
      x += width;
    }
  }
  return [...byColor.entries()]
    .map(([color, subs]) => `<path fill="${color}" d="${subs.join("")}"/>`)
    .join("");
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

function quadAt(t: number, p0: Point, p1: Point, p2: Point): Point {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y,
  };
}

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lengthSq = vx * vx + vy * vy;
  const t = lengthSq > 0 ? Math.min(1, Math.max(0, (wx * vx + wy * vy) / lengthSq)) : 0;
  const cx = ax + vx * t;
  const cy = ay + vy * t;
  return Math.hypot(px - cx, py - cy);
}

function rasterizePolyline(points: Point[], radius: number): Array<[number, number]> {
  let minX = N;
  let minY = N;
  let maxX = 0;
  let maxY = 0;
  for (const point of points) {
    minX = Math.min(minX, Math.floor(point.x - radius - 1));
    minY = Math.min(minY, Math.floor(point.y - radius - 1));
    maxX = Math.max(maxX, Math.ceil(point.x + radius + 1));
    maxY = Math.max(maxY, Math.ceil(point.y + radius + 1));
  }
  const cells: Array<[number, number]> = [];
  for (let y = Math.max(0, minY); y <= Math.min(N - 1, maxY); y += 1) {
    for (let x = Math.max(0, minX); x <= Math.min(N - 1, maxX); x += 1) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      let best = Infinity;
      for (let index = 0; index < points.length - 1; index += 1) {
        const a = points[index];
        const b = points[index + 1];
        best = Math.min(best, distToSegment(cx, cy, a.x, a.y, b.x, b.y));
      }
      if (best <= radius) cells.push([x, y]);
    }
  }
  return cells;
}

function maskClipPath(mask: boolean[][]): string {
  const subs: string[] = [];
  for (let y = 0; y < N; y += 1) {
    let x = 0;
    while (x < N) {
      if (!mask[y][x]) {
        x += 1;
        continue;
      }
      let width = 1;
      while (x + width < N && mask[y][x + width]) width += 1;
      subs.push(`M${x * CELL} ${y * CELL}h${width * CELL}v${CELL}h-${width * CELL}z`);
      x += width;
    }
  }
  return `<path d="${subs.join("")}"/>`;
}

const GLYPHS = {
  z: ["1111", "0010", "0100", "1111"],
  ">": ["100", "010", "001", "010", "100"],
  _: ["111"],
  "?": ["0110", "1001", "0001", "0010", "0100", "0000", "0100"],
  "!": ["111", "111", "111", "111", "000", "111", "111"],
} as const;

export function generatePixelOttoSvg(args: PixelOttoArgs): string {
  const { palette, mood, animated, seed } = args;
  const rng = mulberry32(hashString(seed));
  const jitter = (amount: number) => (rng() * 2 - 1) * amount;
  const quant = (value: number, step = 0.5) => Math.round(value / step) * step;
  const id = (name: string) => `otto-${name}-${args.uidBase}`;

  const ink = palette.ink;
  const cloudFill = palette.cloud;
  const shade = palette.cloudShade;
  const body = palette.body;
  const bodyShade = palette.bodyShade;
  const accent = palette.accent;
  const highlight = palette.highlight ?? accent;
  const scanColor = palette.scan ?? cloudFill;

  // Seeded shape traits, snapped to half cells so the pixel grid stays clean.
  const puffs = [
    { cx: 24, cy: 21.5, r: 10.4 },
    { cx: 14.5, cy: 21.5, r: 5.5 },
    { cx: 33.5, cy: 21.5, r: 5.5 },
    { cx: 19, cy: 15.5, r: 5.3 },
    { cx: 29, cy: 15.5, r: 5.3 },
    { cx: 24, cy: 13.8, r: 6.6 },
  ].map((puff) => ({
    cx: puff.cx + quant(jitter(0.5), 0.25),
    cy: puff.cy + quant(jitter(0.5), 0.25),
    r: puff.r + quant(jitter(0.4), 0.25),
  }));

  const mask: boolean[][] = Array.from({ length: N }, () => Array<boolean>(N).fill(false));
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      const cx = x + 0.5;
      const cy = y + 0.5;
      mask[y][x] = puffs.some((puff) => (cx - puff.cx) ** 2 + (cy - puff.cy) ** 2 <= puff.r ** 2);
    }
  }
  const isMask = (x: number, y: number) => x >= 0 && x < N && y >= 0 && y < N && mask[y][x];

  const cloudBottom: number[] = Array.from({ length: N }, () => 0);
  for (let x = 0; x < N; x += 1) {
    for (let y = 0; y < N; y += 1) {
      if (mask[y][x]) cloudBottom[x] = y;
    }
  }

  const cloudGrid = newGrid();
  for (let y = 0; y < N; y += 1) {
    for (let x = 0; x < N; x += 1) {
      if (!mask[y][x]) continue;
      const boundary =
        !isMask(x - 1, y) || !isMask(x + 1, y) || !isMask(x, y - 1) || !isMask(x, y + 1);
      if (boundary) {
        setCell(cloudGrid, x, y, ink);
      } else if (y >= cloudBottom[x] - 2) {
        setCell(cloudGrid, x, y, shade);
      } else {
        setCell(cloudGrid, x, y, y % 2 === 0 ? cloudFill : scanColor);
      }
    }
  }
  // Pixel highlight on the upper-left puff.
  for (const [x, y] of [
    [17, 12],
    [18, 12],
    [18, 13],
  ] as const) {
    if (isMask(x, y) && cloudGrid[y][x] !== ink && cloudGrid[y][x] !== shade) {
      setCell(cloudGrid, x, y, highlight);
    }
  }

  const accessoryRoll = rng();
  const accessory = accessoryRoll < 0.3 ? 0 : accessoryRoll < 0.55 ? 1 : accessoryRoll < 0.8 ? 2 : 3;

  // ---- Arms (8 tentacles, rasterized thick pixel strokes) ----
  const armStates = Array.isArray(args.arms) && args.arms.length > 0 ? args.arms : null;
  const spreads = [-17, -12, -7.2, -3.2, 3.2, 7.2, 12, 17];
  const armTraits = Array.from({ length: 8 }, () => ({
    dx: quant(jitter(0.7), 0.5),
    curl: quant(jitter(1.5), 0.5),
    length: quant(jitter(1.5), 0.5),
    cp1: quant(jitter(0.8), 0.5),
    cp2: quant(jitter(1), 0.5),
    curlDir: rng() < 0.5 ? -1 : 1,
  }));
  const armSpreadScale = 0.95 + quant(rng() * 0.12, 0.02);

  const armsSvg = spreads
    .map((spread, index) => {
      const trait = armTraits[index];
      const rawArm = armStates ? armStates[index] : null;
      const armState: Mood = armStates
        ? rawArm === "working" || rawArm === "waiting" || rawArm === "happy" || rawArm === "error"
          ? rawArm
          : "idle"
        : mood;
      const raised = armStates ? armState === "waiting" : mood === "waiting" && index === 6;
      const bx = 24 + (index - 3.5) * 3.9 + trait.dx;
      const by = 23.5 + trait.dx * 0.2;
      let tipX = 24 + spread * armSpreadScale + trait.dx * 0.6;
      let tipY = 39.4 - Math.abs(spread) * 0.15 + (index % 2 === 0 ? -0.5 : 0.5) + trait.curl * 0.5 + trait.length;
      if (raised) {
        tipX = 40;
        tipY = 26;
      }
      const cp1: Point = {
        x: bx + (tipX - bx) * 0.2 + trait.cp1,
        y: by + (tipY - by) * (raised ? 0.35 : 0.4) + trait.cp1,
      };
      const cp2: Point = {
        x: bx + (tipX - bx) * 0.72 + trait.cp2,
        y: by + (tipY - by) * 0.86 + trait.cp2 * 0.4,
      };
      const p0: Point = { x: bx, y: by };
      const p3: Point = { x: tipX, y: tipY };
      const tangentX = p3.x - cp2.x;
      const tangentY = p3.y - cp2.y;
      const tangentLength = Math.hypot(tangentX, tangentY) || 1;
      const ux = tangentX / tangentLength;
      const uy = tangentY / tangentLength;
      const curlLength = raised ? 1.8 : 1.1;
      const curlDir = raised ? 1 : trait.curlDir;
      const turnX = curlDir === 1 ? -uy : uy;
      const turnY = curlDir === 1 ? ux : -ux;
      const curlCtrl: Point = { x: p3.x + ux * curlLength, y: p3.y + uy * curlLength };
      const curlEnd: Point = {
        x: p3.x + ux * curlLength * 1.15 + turnX * curlLength * 1.05,
        y: p3.y + uy * curlLength * 1.15 + turnY * curlLength * 1.05,
      };
      const points: Point[] = [];
      for (let step = 0; step <= 28; step += 1) points.push(cubicAt(step / 28, p0, cp1, cp2, p3));
      for (let step = 1; step <= 10; step += 1) points.push(quadAt(step / 10, p3, curlCtrl, curlEnd));

      const armGrid = newGrid();
      const armColor = index % 2 === 0 ? body : ink;
      for (const [x, y] of rasterizePolyline(points, 1.0)) setCell(armGrid, x, y, armColor);
      // Luminous suckers as dark pixel notches.
      for (const t of [0.58, 0.8]) {
        const point = cubicAt(t, p0, cp1, cp2, p3);
        setCell(armGrid, Math.floor(point.x), Math.floor(point.y), shade);
      }

      let dx = 0;
      let dy = 0;
      let duration = 2.6;
      if (armState === "working") {
        dy = index % 2 === 0 ? -5 : 5;
        duration = 0.9 + (index % 3) * 0.15;
      } else if (armState === "happy") {
        dx = index < 4 ? -5 : 5;
        dy = -5;
        duration = 0.7 + (index % 2) * 0.15;
      } else if (armState === "error") {
        dy = 5;
        duration = 3.4;
      } else if (raised) {
        dx = 5;
        dy = -5;
        duration = 0.8;
      } else if (armState === "idle") {
        dx = index < 4 ? -5 : 5;
        duration = 2.4 + index * 0.2;
      } else {
        duration = 3;
      }
      const delay = ((index * 0.37) % 1.4).toFixed(2);
      const motion = animated
        ? ` class="${id("arm")}" style="--dx:${dx}px;--dy:${dy}px;--dur:${duration}s;--delay:-${delay}s"`
        : "";
      return `<g${motion}>${gridPaths(armGrid)}</g>`;
    })
    .join("\n  ");

  // ---- Face ----
  const face = newGrid();
  const cursors = newGrid();
  const cursorOff = rng() < 0.5 ? 1 : 2;

  if (mood === "happy") {
    paintPoints(
      face,
      [
        [18, 21],
        [19, 20],
        [20, 20],
        [21, 21],
        [26, 21],
        [27, 20],
        [28, 20],
        [29, 21],
      ],
      ink,
    );
  } else if (mood === "idle") {
    // Resting: eyes gently closed.
    paintPoints(
      face,
      [
        [18, 21],
        [19, 22],
        [20, 22],
        [21, 21],
        [26, 21],
        [27, 22],
        [28, 22],
        [29, 21],
      ],
      ink,
    );
  } else if (mood === "error") {
    for (const x0 of [17, 27]) {
      paintPoints(
        face,
        [
          [x0, 19],
          [x0 + 4, 19],
          [x0 + 1, 20],
          [x0 + 3, 20],
          [x0 + 2, 21],
          [x0 + 1, 22],
          [x0 + 3, 22],
          [x0, 23],
          [x0 + 4, 23],
        ],
        ink,
      );
    }
  } else {
    fillRect(face, 18, 19, 4, 5, ink);
    fillRect(face, 26, 19, 4, 5, ink);
    fillRect(cursors, 18 + cursorOff, 20, 1, 3, shade);
    fillRect(cursors, 26 + cursorOff, 20, 1, 3, shade);
  }

  if (mood === "working") {
    paintPoints(
      face,
      [
        [17, 16],
        [18, 16],
        [19, 17],
        [20, 17],
        [30, 16],
        [29, 16],
        [28, 17],
        [27, 17],
      ],
      ink,
    );
  } else if (mood === "waiting") {
    paintPoints(
      face,
      [
        [18, 17],
        [19, 16],
        [20, 16],
        [21, 17],
        [26, 17],
        [27, 16],
        [28, 16],
        [29, 17],
      ],
      ink,
    );
  }

  if (mood === "happy") {
    fillRect(face, 22, 25, 4, 1, ink);
    setCell(face, 22, 26, ink);
    setCell(face, 25, 26, ink);
    fillRect(face, 23, 26, 2, 1, accent);
  } else if (mood === "waiting") {
    fillRect(face, 23, 25, 2, 2, ink);
  } else if (mood === "error") {
    paintPoints(
      face,
      [
        [23, 25],
        [24, 25],
        [21, 26],
        [22, 26],
        [25, 26],
        [26, 26],
      ],
      ink,
    );
  } else if (mood === "working") {
    fillRect(face, 22, 26, 4, 1, ink);
  } else {
    paintPoints(
      face,
      [
        [21, 25],
        [22, 25],
        [25, 25],
        [26, 25],
        [23, 26],
        [24, 26],
      ],
      ink,
    );
  }

  if (mood !== "error") {
    paintPoints(
      face,
      [
        [14, 24],
        [15, 24],
        [32, 24],
        [33, 24],
      ],
      accent,
    );
  } else {
    // Sweat drop.
    paintPoints(
      face,
      [
        [11, 15],
        [12, 15],
        [12, 16],
      ],
      accent,
    );
  }

  // ---- Accessories ----
  const accessoryGrid = newGrid();
  if (accessory === 0) {
    paintPoints(
      accessoryGrid,
      [
        [24, 7],
        [24, 6],
        [24, 5],
        [21, 4],
        [22, 4],
        [22, 5],
        [23, 4],
      ],
      accent,
    );
    paintPoints(
      accessoryGrid,
      [
        [25, 4],
        [26, 4],
        [26, 5],
        [27, 4],
      ],
      bodyShade,
    );
    paintPoints(accessoryGrid, [[24, 4]], ink);
  } else if (accessory === 1) {
    paintGlyph(accessoryGrid, 31, 10, ["..1..", ".111.", "11111", ".111.", "..1.."], accent);
  } else if (accessory === 2) {
    paintPoints(
      accessoryGrid,
      [
        [13, 17],
        [15, 19],
        [13, 20],
      ],
      accent,
    );
  }

  // ---- Antenna (always on the pixel build's left side) ----
  const antennaGrid = newGrid();
  paintPoints(
    antennaGrid,
    [
      [18, 11],
      [17, 10],
      [16, 9],
      [15, 8],
      [15, 7],
      [14, 6],
    ],
    ink,
  );
  const orbGrid = newGrid();
  fillRect(orbGrid, 12, 4, 2, 2, accent);
  setCell(orbGrid, 12, 4, highlight);

  // ---- Decorations ----
  const decorGrid = newGrid();
  const decorFx = newGrid(); // twinkling pixels
  if (mood === "idle") {
    paintGlyph(decorGrid, 32, 15, GLYPHS.z, accent);
    paintGlyph(decorGrid, 38, 9, GLYPHS.z, ink);
    paintGlyph(decorGrid, 43, 4, GLYPHS.z, bodyShade);
  } else if (mood === "working") {
    fillRect(decorGrid, 34, 3, 11, 8, ink);
    paintGlyph(decorGrid, 36, 4, GLYPHS[">"], shade);
    fillRect(decorGrid, 40, 8, 3, 1, shade);
  } else if (mood === "waiting") {
    paintGlyph(decorGrid, 37, 4, GLYPHS["?"], accent);
  } else if (mood === "happy") {
    fillRect(decorGrid, 35, 2, 10, 10, ink);
    paintPoints(
      decorGrid,
      [
        [36, 6],
        [37, 7],
        [38, 8],
        [39, 7],
        [40, 6],
        [41, 5],
        [41, 4],
      ],
      shade,
    );
    // Sparkles.
    paintPoints(decorFx, [[8, 8], [7, 9], [8, 9], [9, 9], [8, 10]], accent);
    paintPoints(decorFx, [[38, 14], [37, 15], [38, 15], [39, 15], [38, 16]], accent);
    paintPoints(decorFx, [[44, 15], [44, 16], [44, 17]], bodyShade);
  } else if (mood === "error") {
    paintGlyph(decorGrid, 39, 3, GLYPHS["!"], accent);
  }

  // ---- Holo base ----
  const baseGrid = newGrid();
  for (let x = 7; x <= 41; x += 1) {
    for (let y = 42; y <= 45; y += 1) {
      const d = ((x + 0.5 - 24) / 15) ** 2 + ((y + 0.5 - 43.5) / 2.4) ** 2;
      if (Math.abs(d - 1) < 0.5 && (x + y) % 2 === 0) setCell(baseGrid, x, y, accent);
    }
  }

  // ---- Glitch pixels ----
  const glitchGrid = newGrid();
  const glitchPalette = [accent, ink, bodyShade];
  for (let index = 0; index < 6; index += 1) {
    const leftSide = rng() < 0.5;
    const gx = leftSide ? 2 + Math.floor(rng() * 5) : 40 + Math.floor(rng() * 5);
    const gy = 7 + Math.floor(rng() * 32);
    const gw = rng() < 0.5 ? 1 : 2;
    const gh = rng() < 0.5 ? 1 : 2;
    const color = glitchPalette[Math.floor(rng() * glitchPalette.length)];
    fillRect(glitchGrid, gx, gy, gw, gh, color);
  }

  const cursorSvg = gridPaths(cursors);
  const faceSvg = gridPaths(face);
  const accessoriesSvg = gridPaths(accessoryGrid);

  const floatClass = animated ? ` class="${id("float")}"` : "";
  const decorSvg = gridPaths(decorGrid);
  const twinkleClass = animated ? ` class="${id("twinkle")}"` : "";
  const glitchSvg = `<g${animated ? ` class="${id("glitch")}"` : ""}>${gridPaths(glitchGrid)}</g>`;

  const antennaSvg = `<g>
    ${gridPaths(antennaGrid)}
    <g${animated ? ` class="${id("pulse")}"` : ""}>${gridPaths(orbGrid)}</g>
  </g>`;

  const scanSvg = animated
    ? `<g clip-path="url(#${id("cloud-clip")})">
    <rect class="${id("scan")}" x="0" y="0" width="240" height="5" fill="${ink}" opacity=".16"/>
  </g>`
    : "";

  const css = animated
    ? `<style>
    .${id("arm")} { animation: ${id("bob")} var(--dur, 2s) step-end infinite; animation-delay: var(--delay, 0s); }
    .${id("breathe")} { animation: ${id("breathe-anim")} 3.8s step-end infinite; }
    .${id("float")} { animation: ${id("float-anim")} 2.8s step-end infinite; animation-delay: -0.4s; }
    .${id("cursor")} { animation: ${id("blink")} 3.2s step-end infinite; }
    .${id("pulse")} { animation: ${id("pulse-anim")} 1.8s step-end infinite; }
    .${id("scan")} { animation: ${id("scan-anim")} 5s steps(44) infinite; }
    .${id("glitch")} { animation: ${id("glitch-anim")} 4.2s step-end infinite; }
    .${id("twinkle")} { animation: ${id("twinkle-anim")} 1.4s step-end infinite; }
    @keyframes ${id("bob")} { 0%, 100% { transform: translate(0, 0); } 50% { transform: translate(var(--dx, 0px), var(--dy, 0px)); } }
    @keyframes ${id("breathe-anim")} { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
    @keyframes ${id("float-anim")} { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-5px); } }
    @keyframes ${id("blink")} { 0%, 44% { opacity: 1; } 45%, 55% { opacity: 0; } 56%, 100% { opacity: 1; } }
    @keyframes ${id("pulse-anim")} { 0%, 100% { opacity: 1; } 50% { opacity: 0.3; } }
    @keyframes ${id("scan-anim")} { 0% { transform: translateY(0); } 100% { transform: translateY(220px); } }
    @keyframes ${id("glitch-anim")} { 0%, 82%, 100% { opacity: 1; } 84% { opacity: 0.2; } 86% { opacity: 0.85; } 88% { opacity: 0.15; } 90% { opacity: 1; } }
    @keyframes ${id("twinkle-anim")} { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }
    @media (prefers-reduced-motion: reduce) {
      .${id("arm")}, .${id("breathe")}, .${id("float")}, .${id("cursor")}, .${id("pulse")}, .${id("scan")}, .${id("glitch")}, .${id("twinkle")} { animation: none !important; }
    }
  </style>`
    : "";

  const title = escapeXml(args.title);
  const widthAttr = escapeXml(args.widthAttr);
  const backgroundSvg = args.background
    ? `<rect width="240" height="240" fill="${escapeXml(args.background)}"/>`
    : "";

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${widthAttr}" height="${widthAttr}" viewBox="0 0 240 240" shape-rendering="crispEdges" role="img" aria-label="${title}">
  <title>${title}</title>
  ${css}
  <defs>
    <clipPath id="${id("cloud-clip")}">${maskClipPath(mask)}</clipPath>
  </defs>
  ${backgroundSvg}
  <g opacity=".55">${gridPaths(baseGrid)}</g>
  <g>
  ${armsSvg}
  </g>
  <g${animated ? ` class="${id("breathe")}"` : ""}>
    ${gridPaths(cloudGrid)}
    ${accessoriesSvg}
    ${antennaSvg}
    ${faceSvg}
    ${animated ? `<g class="${id("cursor")}">${cursorSvg}</g>` : cursorSvg}
    ${scanSvg}
  </g>
  <g${floatClass}>${decorSvg}</g>
  <g${twinkleClass}>${gridPaths(decorFx)}</g>
  ${glitchSvg}
</svg>`;
}
