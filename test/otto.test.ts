import assert from "node:assert/strict";
import test from "node:test";
import {
  MOOD_IDS,
  MOOD_LABELS,
  PALETTES,
  PALETTE_IDS,
  generateOttoSvg,
  normalizeMood,
  normalizeMoodOverride,
  normalizePalette,
  normalizeSeed,
} from "../shared/otto.ts";
import { MOOD_QUIPS, pickQuip } from "../shared/quips.ts";

test("generates a well-formed, deterministic SVG", () => {
  const first = generateOttoSvg({ seed: "otto", palette: "cloud", mood: "idle", animated: false });
  const second = generateOttoSvg({ seed: "otto", palette: "cloud", mood: "idle", animated: false });
  assert.equal(first, second);
  assert.match(first, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
  assert.match(first, /viewBox="0 0 240 240"/);
  assert.match(first, /<title>Otto/);
  assert.doesNotMatch(first, /<style>/);
  assert.match(first, /<\/svg>$/);
});

test("animated SVG carries its own scoped CSS and honors reduced motion", () => {
  const svg = generateOttoSvg({ seed: "otto", palette: "cyber", mood: "working", animated: true });
  assert.match(svg, /<style>/);
  assert.match(svg, /@keyframes/);
  assert.match(svg, /prefers-reduced-motion/);
  assert.match(svg, /--r:/);
  const pixel = generateOttoSvg({ seed: "otto", palette: "amber", mood: "working", animated: true });
  assert.match(pixel, /<style>/);
  assert.match(pixel, /@keyframes/);
  assert.match(pixel, /prefers-reduced-motion/);
  assert.match(pixel, /--dx:/);
  const still = generateOttoSvg({ seed: "otto", palette: "amber", mood: "working", animated: false });
  assert.doesNotMatch(still, /<style>/);
});

test("idle Otto rests with closed eyes in both art styles", () => {
  const vectorIdle = generateOttoSvg({ seed: "otto", style: "vector", palette: "cloud", mood: "idle", animated: true });
  const vectorWorking = generateOttoSvg({ seed: "otto", style: "vector", palette: "cloud", mood: "working", animated: true });
  assert.doesNotMatch(vectorIdle, /class="otto-cursor-/);
  assert.match(vectorWorking, /class="otto-cursor-/);

  const pixelIdle = generateOttoSvg({ seed: "otto", style: "pixel", palette: "amber", mood: "idle", animated: false });
  const pixelWorking = generateOttoSvg({ seed: "otto", style: "pixel", palette: "amber", mood: "working", animated: false });
  assert.ok(pixelIdle.includes("M95 110h10v5h-10z"), "pixel idle should draw closed-eye arcs");
  assert.ok(pixelWorking.includes("M90 95h20v5h-20z"), "pixel working should keep open eyes");
});

test("seed changes the drawing but not the identity", () => {
  const a = generateOttoSvg({ seed: "polpo-42", mood: "idle", animated: false });
  const b = generateOttoSvg({ seed: "nuvola-7", mood: "idle", animated: false });
  assert.notEqual(a, b);
  assert.match(a, /Otto, polpo-nuvola/);
  assert.match(b, /Otto, polpo-nuvola/);
});

test("each mood gets its own expression and title", () => {
  const drawings = new Set<string>();
  for (const mood of MOOD_IDS) {
    const svg = generateOttoSvg({ seed: "otto", mood, animated: false });
    assert.ok(svg.includes(MOOD_LABELS[mood]));
    drawings.add(svg.replace(/otto-[a-z-]+-[a-z0-9]+/g, "id"));
  }
  assert.equal(drawings.size, MOOD_IDS.length);
});

test("every palette paints the mascot with its own colors", () => {
  for (const palette of PALETTE_IDS) {
    const colors = PALETTES[palette];
    const svg = generateOttoSvg({ seed: "otto", palette, mood: "happy", animated: false });
    assert.ok(svg.includes(colors.body), `${palette} body color missing`);
    assert.ok(svg.includes(colors.ink), `${palette} ink color missing`);
    assert.ok(svg.includes(colors.accent), `${palette} accent color missing`);
  }
});

test("amber palette renders crisp pixel art in amber-on-black", () => {
  const idle = generateOttoSvg({ seed: "otto", palette: "amber", mood: "idle", animated: false });
  assert.match(idle, /shape-rendering="crispEdges"/);
  assert.doesNotMatch(idle, /feGaussianBlur/);
  assert.doesNotMatch(idle, /<circle/);
  assert.ok(idle.includes(PALETTES.amber.ink));
  assert.ok(idle.includes(PALETTES.amber.body));
  assert.ok(idle.includes(PALETTES.amber.accent));
  const happy = generateOttoSvg({ seed: "otto", palette: "amber", mood: "happy", animated: false });
  assert.notEqual(idle, happy);
  const otherSeed = generateOttoSvg({ seed: "polpo-42", palette: "amber", mood: "idle", animated: false });
  assert.notEqual(idle, otherSeed);
});

test("cyber palette adds neon glow, scanlines, antenna, and holo ring", () => {
  const cyber = generateOttoSvg({ seed: "otto", palette: "cyber", mood: "idle", animated: false });
  assert.match(cyber, /feGaussianBlur/);
  assert.match(cyber, /scan-pattern/);
  assert.match(cyber, /M 88 58 L 67 29/);
  assert.match(cyber, /stroke-dasharray="3 6"/);
  const classic = generateOttoSvg({ seed: "otto", palette: "cloud", mood: "idle", animated: false });
  assert.doesNotMatch(classic, /feGaussianBlur/);
  assert.doesNotMatch(classic, /scan-pattern/);
});

test("size and escaping are safe", () => {
  const svg = generateOttoSvg({
    seed: `<script>&"`,
    mood: "idle",
    animated: false,
    size: 512,
  });
  assert.match(svg, /width="512" height="512"/);
  assert.ok(!svg.includes("<script>"));
  assert.ok(svg.includes("&lt;script&gt;"));
});

test("normalizers fall back safely", () => {
  assert.equal(normalizeSeed("   "), "otto");
  assert.equal(normalizeSeed(42), "otto");
  assert.equal(normalizeSeed("x".repeat(100)).length, 64);
  assert.equal(normalizePalette("nope"), "amber");
  assert.equal(normalizeMood("nope"), "idle");
  assert.equal(normalizeMoodOverride("nope"), "auto");
  assert.equal(normalizePalette("sunset"), "sunset");
  assert.equal(normalizePalette("cyber"), "cyber");
  assert.equal(normalizePalette("amber"), "amber");
  assert.equal(normalizeMood("waiting"), "waiting");
  assert.equal(normalizeMoodOverride("auto"), "auto");
});

test("quips are deterministic, short, and cover every mood", () => {
  for (const mood of MOOD_IDS) {
    assert.ok((MOOD_QUIPS[mood]?.length ?? 0) >= 4);
    const first = pickQuip(mood, "otto", 3);
    const second = pickQuip(mood, "otto", 3);
    assert.equal(first, second);
    assert.ok(first.length > 0 && first.length <= 80);
    assert.ok(MOOD_QUIPS[mood].includes(first));
  }
});
