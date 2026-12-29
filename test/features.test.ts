import assert from "node:assert/strict";
import test from "node:test";
import {
  ART_STYLE_IDS,
  MOOD_IDS,
  OTTO_SHEET_HEIGHT,
  OTTO_SHEET_WIDTH,
  generateOttoSheetSvg,
  generateOttoSvg,
  normalizeArtStyle,
} from "../shared/otto.ts";
import { MOOD_QUIPS, MOOD_QUIPS_BY_LANGUAGE, pickQuip } from "../shared/quips.ts";
import { assignArmStates, buildArmStates, normalizeArmStates, threadMood, type ThreadLike } from "../shared/reactions.ts";
import { isMobileDevice } from "../shared/viewport.ts";
import { hideThreadToasts, isThreadToastTitle } from "../shared/toast.ts";
import { LANGUAGE_IDS, STRINGS, getStrings, moodLabels, normalizeLanguage, paletteLabels } from "../shared/i18n.ts";
import { creditsRemaining, isLowCredits } from "../shared/credits.ts";

const IDLE_ARMS = ["idle", "idle", "idle", "idle", "idle", "idle", "idle", "idle"];

test("art style is independent from palette effects", () => {
  assert.deepEqual([...ART_STYLE_IDS], ["pixel", "vector"]);
  assert.equal(normalizeArtStyle("vector"), "vector");
  assert.equal(normalizeArtStyle("pixel"), "pixel");
  assert.equal(normalizeArtStyle("nope"), "pixel");
  assert.equal(normalizeArtStyle(undefined), "pixel");

  const cyberPixel = generateOttoSvg({
    seed: "otto",
    palette: "cyber",
    style: "pixel",
    mood: "idle",
    animated: false,
  });
  assert.match(cyberPixel, /shape-rendering="crispEdges"/);
  assert.doesNotMatch(cyberPixel, /feGaussianBlur/);

  const amberVector = generateOttoSvg({
    seed: "otto",
    palette: "amber",
    style: "vector",
    mood: "idle",
    animated: false,
  });
  assert.doesNotMatch(amberVector, /shape-rendering="crispEdges"/);
  assert.match(amberVector, /<circle/);
});

test("per-arm states change arms without changing the legacy default", () => {
  const idleArms = generateOttoSvg({
    palette: "cloud",
    style: "vector",
    mood: "idle",
    arms: IDLE_ARMS,
    animated: false,
  });
  const waitingArms = generateOttoSvg({
    palette: "cloud",
    style: "vector",
    mood: "idle",
    arms: ["waiting", ...IDLE_ARMS.slice(1)],
    animated: false,
  });
  assert.notEqual(idleArms, waitingArms);
  assert.match(waitingArms, /190 162/);
  assert.doesNotMatch(idleArms, /190 162/);

  const pixelIdle = generateOttoSvg({
    palette: "amber",
    style: "pixel",
    mood: "idle",
    arms: IDLE_ARMS,
    animated: false,
  });
  const pixelWaiting = generateOttoSvg({
    palette: "amber",
    style: "pixel",
    mood: "idle",
    arms: ["idle", "waiting", ...IDLE_ARMS.slice(2)],
    animated: false,
  });
  assert.notEqual(pixelIdle, pixelWaiting);

  const legacy = generateOttoSvg({ palette: "cloud", mood: "waiting", animated: false });
  assert.match(legacy, /190 162/);
});

test("optional export background adds a full-size rect", () => {
  for (const style of ["pixel", "vector"] as const) {
    const transparent = generateOttoSvg({ palette: "amber", style, animated: false });
    const backed = generateOttoSvg({
      palette: "amber",
      style,
      animated: false,
      background: "#123456",
    });
    assert.doesNotMatch(transparent, /<rect width="240" height="240" fill="#123456"\/>/);
    assert.match(backed, /<rect width="240" height="240" fill="#123456"\/>/);
  }
});

test("sprite sheet contains all five moods at the expected size", () => {
  const sheet = generateOttoSheetSvg({
    seed: "otto",
    palette: "amber",
    style: "vector",
    uid: "test",
  });
  assert.match(sheet, new RegExp(`width="${OTTO_SHEET_WIDTH}" height="${OTTO_SHEET_HEIGHT}"`));
  assert.equal((sheet.match(/<title>Otto/g) ?? []).length, MOOD_IDS.length);
  assert.equal((sheet.match(/role="img"/g) ?? []).length, MOOD_IDS.length + 1);
  assert.match(sheet, /<circle/);
  assert.doesNotMatch(sheet, /crispEdges/);
  const backed = generateOttoSheetSvg({
    palette: "amber",
    style: "pixel",
    background: "#000000",
    uid: "test",
  });
  assert.match(backed, /<rect width="720" height="480" fill="#000000"\/>/);
});

test("thread moods and arm states follow live thread priority", () => {
  assert.equal(threadMood({ id: "a", status: "error", hasPendingInteraction: true }), "waiting");
  assert.equal(threadMood({ id: "a", status: "error" }), "error");
  assert.equal(threadMood({ id: "a", indicator: "unread-error" }), "error");
  assert.equal(threadMood({ id: "a", status: "active" }), "working");
  assert.equal(threadMood({ id: "a", status: "starting" }), "working");
  assert.equal(threadMood({ id: "a", indicator: "unread-success" }), "happy");
  assert.equal(threadMood({ id: "a", status: "idle" }), "idle");

  const threads: ThreadLike[] = [
    { id: "t3", status: "active" },
    { id: "t1", hasPendingInteraction: true },
    { id: "t2", status: "error" },
    { id: "hidden", status: "active", isHidden: true },
    { id: "idle", status: "idle" },
  ];
  const arms = buildArmStates(threads);
  assert.equal(arms.length, 8);
  assert.deepEqual(arms.slice(0, 3), ["waiting", "error", "working"]);
  assert.ok(arms.slice(3).every((state) => state === "idle"));
  assert.deepEqual(buildArmStates(threads, 2), ["waiting", "error"]);
});

test("arm state normalizer rejects empty and bad values", () => {
  assert.equal(normalizeArmStates(undefined), undefined);
  assert.equal(normalizeArmStates([]), undefined);
  assert.equal(normalizeArmStates("waiting"), undefined);
  assert.deepEqual(normalizeArmStates(["waiting", "nope", 4], "error"), ["waiting", "error", "error"]);
  assert.equal(normalizeArmStates(Array(9).fill("working"))?.length, 8);
});

test("mobile detection covers narrow and touch-first viewports", () => {
  assert.equal(isMobileDevice({ width: 390 }), true);
  assert.equal(isMobileDevice({ width: 767 }), true);
  assert.equal(isMobileDevice({ width: 1280 }), false);
  assert.equal(isMobileDevice({ width: 1024, coarsePointer: true, maxTouchPoints: 5 }), true);
  assert.equal(isMobileDevice({ width: 1280, coarsePointer: true, maxTouchPoints: 0 }), false);
  assert.equal(isMobileDevice({ width: 0 }), false);
});

test("Italian and English strings stay in sync", () => {
  assert.deepEqual([...LANGUAGE_IDS], ["it", "en"]);
  assert.equal(normalizeLanguage("en"), "en");
  assert.equal(normalizeLanguage("fr"), "it");
  assert.equal(normalizeLanguage(undefined), "it");
  assert.deepEqual(Object.keys(STRINGS.it).sort(), Object.keys(STRINGS.en).sort());
  assert.equal(getStrings("en").openStudio, "Open studio");
  assert.equal(getStrings("it").openStudio, "Apri studio");
  assert.equal(getStrings("en").eventFailed("Deploy"), "Error: Deploy.");
  assert.equal(getStrings("it").eventFailed("Deploy"), "Errore: Deploy.");
  assert.notEqual(moodLabels("it").waiting, moodLabels("en").waiting);
  assert.equal(paletteLabels("it").cloud, "Nuvola");
  assert.equal(paletteLabels("en").cloud, "Cloud");
  assert.equal(paletteLabels("en").mono, "Monochrome");
  assert.equal(paletteLabels("it").amber, "Ambra Pixel");
  assert.equal(paletteLabels("en").amber, "Amber Pixel");
});

test("English quips cover every mood and stay short", () => {
  for (const mood of MOOD_IDS) {
    assert.ok((MOOD_QUIPS_BY_LANGUAGE.en[mood]?.length ?? 0) >= 4);
    assert.ok((MOOD_QUIPS[mood]?.length ?? 0) >= 4);
    const first = pickQuip(mood, "otto", 2, "en");
    const second = pickQuip(mood, "otto", 2, "en");
    assert.equal(first, second);
    assert.ok(first.length > 0 && first.length <= 80);
    assert.ok(MOOD_QUIPS_BY_LANGUAGE.en[mood].includes(first));
    assert.ok(!MOOD_QUIPS[mood].includes(first));
  }
  assert.ok(MOOD_QUIPS.idle.includes(pickQuip("idle", "otto", 3)));
});

test("credit watcher measures remaining credits, including extras", () => {
  assert.equal(creditsRemaining({ credits: 90, credits_limit: 100 }), 10);
  assert.equal(creditsRemaining({ credits: 100, credits_limit: 100, extra_credits: 25 }), 25);
  assert.equal(creditsRemaining({ credits: 0, credits_limit: 100, extra_credits: 5 }), 105);
  assert.equal(creditsRemaining({ credits: null, credits_limit: 100 }), null);
  assert.equal(creditsRemaining({ credits: 10, credits_limit: 0 }), null);
  assert.equal(isLowCredits({ credits: 90, credits_limit: 100 }), true);
  assert.equal(isLowCredits({ credits: 85, credits_limit: 100 }), true);
  assert.equal(isLowCredits({ credits: 80, credits_limit: 100 }), false);
  assert.equal(isLowCredits({ credits: 100, credits_limit: 100, extra_credits: 25 }), false);
  assert.equal(isLowCredits({ credits: 100, credits_limit: 100, extra_credits: 5 }), true);
  assert.equal(isLowCredits({ credits: null, credits_limit: 100 }), false);
});

test("active threads keep their arm across updates", () => {
  const first = assignArmStates([
    { id: "a", status: "active" },
    { id: "b", status: "error" },
  ]);
  assert.deepEqual(first.slots, { a: 0, b: 1 });
  assert.deepEqual(first.states.slice(0, 2), ["working", "error"]);

  const second = assignArmStates(
    [
      { id: "c", status: "active" },
      { id: "b", status: "error" },
    ],
    first.slots,
  );
  assert.deepEqual(second.slots, { c: 0, b: 1 });
  assert.deepEqual(second.states.slice(0, 2), ["working", "error"]);

  const freed = assignArmStates(
    [
      { id: "a", status: "active" },
      { id: "b", status: "idle" },
    ],
    second.slots,
  );
  assert.deepEqual(freed.slots, { a: 0 });
  assert.deepEqual(freed.states, ["working", "idle", "idle", "idle", "idle", "idle", "idle", "idle"]);

  const overflow = Array.from({ length: 9 }, (_, index) => ({
    id: `t${index}`,
    status: "active",
  }));
  const eight = assignArmStates(overflow);
  assert.equal(Object.keys(eight.slots).length, 8);
  assert.equal(eight.slots.t8, undefined);
  const rotated = assignArmStates(overflow.slice(1), eight.slots);
  assert.equal(rotated.slots.t8, 0);
});

test("thread restore and archive toasts are the only hidden ones", () => {
  assert.equal(isThreadToastTitle("Restored"), true);
  assert.equal(isThreadToastTitle("Archiving…"), true);
  assert.equal(isThreadToastTitle(" Archived "), true);
  assert.equal(isThreadToastTitle("Cloudroom is up to date"), false);
  assert.equal(isThreadToastTitle(""), false);
});
test("hideThreadToasts hides Cloudroom's compact custom-JSX toast by test id", () => {
  const makeToast = (title: string | null) => {
    const attrs = new Map<string, string>();
    return {
      attrs,
      querySelector(selector: string) {
        return title !== null && selector.includes('data-testid="app-toast-title"') ? { textContent: title } : null;
      },
      setAttribute(name: string, value: string) { attrs.set(name, value); },
      removeAttribute(name: string) { attrs.delete(name); },
      getAttribute(name: string) { return attrs.get(name) ?? null; },
    };
  };
  const archived = makeToast("Archived");
  const updated = makeToast("Cloudroom is up to date");
  const style = { id: "", textContent: "" };
  const doc = {
    head: { appendChild() {} },
    getElementById(id: string) { return style.id === id ? style : null; },
    createElement() { return style; },
    querySelectorAll() { return [archived, updated]; },
    body: {},
    documentElement: {},
  };
  const previousDocument = globalThis.document;
  const previousObserver = globalThis.MutationObserver;
  globalThis.document = doc as unknown as Document;
  globalThis.MutationObserver = class { observe() {} disconnect() {} } as unknown as typeof MutationObserver;
  try {
    const cleanup = hideThreadToasts();
    assert.equal(archived.getAttribute("data-thread-toast-hidden"), "true");
    assert.equal(updated.getAttribute("data-thread-toast-hidden"), null);
    assert.match(style.textContent, /display: none !important/);
    cleanup();
  } finally {
    globalThis.document = previousDocument;
    globalThis.MutationObserver = previousObserver;
  }
});

