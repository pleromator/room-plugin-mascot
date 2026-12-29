// Otto's languages: Italian (default) and English.
// Shared by the server (CLI, event bubbles), the frontend (overlay, studio), and tests.
import { PALETTE_IDS, PALETTES, type Mood, type PaletteId } from "./otto.ts";

export const LANGUAGE_IDS = ["it", "en"] as const;
export type Language = (typeof LANGUAGE_IDS)[number];

export function normalizeLanguage(value: unknown): Language {
  return value === "en" ? "en" : "it";
}

const PALETTE_LABELS_EN: Record<PaletteId, string> = {
  amber: "Amber Pixel",
  cyber: "Cyber Neon",
  cloud: "Cloud",
  ink: "Ink",
  sunset: "Sunset",
  matrix: "Matrix",
  mono: "Monochrome",
};

export function paletteLabels(lang: Language): Record<PaletteId, string> {
  if (lang === "en") return PALETTE_LABELS_EN;
  return Object.fromEntries(PALETTE_IDS.map((id) => [id, PALETTES[id].label])) as Record<
    PaletteId,
    string
  >;
}

export function moodLabels(lang: Language): Record<Mood, string> {
  if (lang === "en") {
    return {
      idle: "idle",
      working: "working",
      waiting: "waiting",
      happy: "happy",
      error: "grumpy",
    };
  }
  return {
    idle: "a riposo",
    working: "al lavoro",
    waiting: "in attesa",
    happy: "contento",
    error: "stizzito",
  };
}

export interface Strings {
  // Overlay / card
  overlayAria: (mood: string) => string;
  dragTitle: string;
  dragLockedTitle: string;
  close: string;
  openStudio: string;
  hideOtto: string;
  silence1h: string;
  resumeQuips: string;
  silenceTitle: string;
  silenceHint: string;
  silencePaused: string;
  silencedFor: (minutes: number) => string;
  openThread: string;
  threadsWaiting: string;
  threadsErrors: string;
  threadsWorking: string;
  threadLabel: string;
  summaryWaiting: (n: number) => string;
  summaryErrors: (n: number) => string;
  summaryWorking: (n: number) => string;
  summaryDone: (n: number) => string;
  summaryNone: string;

  // Studio
  waking: string;
  eyebrowPixel: string;
  eyebrowCyber: string;
  eyebrowPlain: string;
  headlinePixel: string;
  headlineCyber: string;
  headlinePlain: string;
  moodTitle: string;
  moodHint: string;
  auto: string;
  moodNow: (moodLabel: string, summary: string) => string;
  paletteTitle: string;
  styleTitle: string;
  styleHint: string;
  stylePixel: string;
  styleVector: string;
  shapeTitle: string;
  shapeHint: string;
  seedLabel: string;
  generate: string;
  dice: string;
  behaviorTitle: string;
  showCompanion: string;
  showCompanionHint: string;
  autoQuips: string;
  autoQuipsHint: string;
  showOnMobile: string;
  showOnMobileHint: string;
  compactMode: string;
  compactModeHint: string;
  lockPosition: string;
  lockPositionHint: string;
  languageLabel: string;
  languageHint: string;
  resetPosition: string;
  resetPositionHint: string;
  positionReset: string;
  previewRealSize: string;
  previewRealHint: string;
  previewNormal: string;
  previewCompact: string;
  exportSizeLabel: string;
  transparentBackground: string;
  transparentHint: string;
  copySvg: string;
  downloadSvg: string;
  downloadPng: string;
  sheetLabel: string;
  downloadSheetSvg: string;
  downloadSheetPng: string;
  svgCopied: string;
  copyFailed: string;
  svgSaved: string;
  downloadFailed: string;
  creatingPng: string;
  pngSaved: string;
  pngFailed: string;
  sheetSvgSaved: string;
  sheetPngSaved: string;
  sheetFailed: string;
  fromTerminal: string;

  // Event bubbles
  eventFailed: (title: string) => string;
  eventWaiting: (title: string) => string;
  eventDone: (title: string) => string;
  eventCreditsLow: (credits: string, limit: string) => string;

  // CLI
  cliHelp: string;
  cliCompanion: (visible: boolean) => string;
  cliPhone: (visible: boolean) => string;
  cliLock: (locked: boolean) => string;
  cliLockSet: (locked: boolean) => string;
  cliPalette: (id: string, label: string) => string;
  cliStyle: (id: string, label: string) => string;
  cliSeed: (seed: string) => string;
  cliMood: (value: string) => string;
  cliQuips: (on: boolean) => string;
  cliSilenceNone: string;
  cliSilenceRemaining: (minutes: number) => string;
  cliBubbleNone: string;
  cliBubble: (text: string) => string;
  cliBubbleLabel: string;
  cliMoodAuto: string;
  cliMoodSet: (value: string) => string;
  cliPaletteSet: (value: string, label: string) => string;
  cliStyleSet: (value: string, label: string) => string;
  cliSeedSet: (value: string) => string;
  cliLanguageSet: (value: string) => string;
  cliSilenceSet: (minutes: number) => string;
  cliSilenceCleared: string;
  cliSaid: (text: string) => string;
  cliExported: (path: string, seed: string, palette: string, mood: string) => string;
  cliExportedSheet: (path: string, seed: string, palette: string) => string;
  cliUnknownPalette: (raw: string, values: string) => string;
  cliUnknownMood: (raw: string, values: string) => string;
  cliUnknownStyle: (raw: string, values: string) => string;
  cliUnknownLanguage: (raw: string, values: string) => string;
  cliUnknownOption: (name: string) => string;
  cliOptionNeedsValue: (name: string) => string;
  cliUnknownCommand: (sub: string) => string;
  cliUsageSay: string;
  cliUsageSilence: string;
  cliUsageLock: string;
  cliEmptySpeech: string;
  cliUnknownState: (kind: string, raw: string, values: string) => string;
}

const IT: Strings = {
  overlayAria: (mood) => `Otto, ${mood}. Apri il compagno.`,
  dragTitle: "Otto — trascinami",
  dragLockedTitle: "Otto — posizione bloccata",
  close: "Chiudi",
  openStudio: "Apri studio",
  hideOtto: "Nascondi Otto",
  silence1h: "Silenzia 1h",
  resumeQuips: "Riattiva",
  silenceTitle: "Silenzio",
  silenceHint: "Mette in pausa le battute automatiche per un'ora.",
  silencePaused: "Battute automatiche in pausa.",
  silencedFor: (minutes) => `Silenzio ${minutes}m`,
  openThread: "Apri il thread",
  threadsWaiting: "Ti aspettano",
  threadsErrors: "In errore",
  threadsWorking: "Al lavoro",
  threadLabel: "Thread:",
  summaryWaiting: (n) => `${n} thread in attesa di te`,
  summaryErrors: (n) => `${n} thread con errori`,
  summaryWorking: (n) => `${n} thread al lavoro`,
  summaryDone: (n) => `${n} thread conclusi`,
  summaryNone: "Nessun thread al lavoro",

  waking: "Sto svegliando Otto…",
  eyebrowPixel: "// terminal ambra · online",
  eyebrowCyber: "// cloud-node 08 · online",
  eyebrowPlain: "// companion",
  headlinePixel: "Polpo-nuvola 3.0 — pixel, otto braccia, un solo obiettivo.",
  headlineCyber: "Polpo-nuvola 2.0 — otto braccia, un solo obiettivo.",
  headlinePlain: "Il polpo-nuvola che vive nel tuo Cloudroom. Otto braccia, un solo obiettivo.",
  moodTitle: "Umore",
  moodHint: "Auto segue i thread: lavora, aspetta te, esulta o si lamenta.",
  auto: "Auto",
  moodNow: (label, summary) => `Ora: ${label} — ${summary.toLowerCase()}.`,
  paletteTitle: "Palette",
  styleTitle: "Stile",
  styleHint: "Indipendente dalla palette.",
  stylePixel: "Pixel art",
  styleVector: "Vettoriale",
  shapeTitle: "Forma",
  shapeHint: "Il seed cambia nuvolette, braccia, occhi e accessorio. Stesso seed, stesso Otto.",
  seedLabel: "Seed della forma",
  generate: "Genera",
  dice: "Dado",
  behaviorTitle: "Comportamento",
  showCompanion: "Compagno fluttuante",
  showCompanionHint: "Otto resta in un angolo dell'app.",
  autoQuips: "Battute automatiche",
  autoQuipsHint: "Commenta i cambi di stato dei thread.",
  showOnMobile: "Mostra sul telefono",
  showOnMobileHint: "Otto appare anche quando apri Cloudroom dal cellulare.",
  compactMode: "Modalità compatta",
  compactModeHint: "Riduce Otto a 48px e lo lascia semi-trasparente a riposo.",
  lockPosition: "Blocca posizione",
  lockPositionHint: "Impedisce di trascinare Otto per sbaglio. La posizione resta quella attuale.",
  languageLabel: "Lingua di Otto",
  languageHint: "Battute, pannello e comandi CLI.",
  resetPosition: "Reimposta posizione",
  resetPositionHint: "Riporta Otto nell'angolo in basso a destra.",
  positionReset: "Posizione reimpostata",
  previewRealSize: "Dimensione reale",
  previewRealHint: "Come appare nell'overlay.",
  previewNormal: "86px",
  previewCompact: "48px",
  exportSizeLabel: "Dimensione export",
  transparentBackground: "Sfondo trasparente",
  transparentHint: "Se spento, aggiunge lo sfondo scuro della palette.",
  copySvg: "Copia SVG",
  downloadSvg: "Scarica SVG",
  downloadPng: "Scarica PNG",
  sheetLabel: "Sheet",
  downloadSheetSvg: "Scarica sheet SVG",
  downloadSheetPng: "Scarica sheet PNG",
  svgCopied: "SVG copiato negli appunti",
  copyFailed: "Copia non riuscita",
  svgSaved: "SVG salvato",
  downloadFailed: "Download non riuscito",
  creatingPng: "Creo il PNG…",
  pngSaved: "PNG salvato",
  pngFailed: "PNG non riuscito",
  sheetSvgSaved: "Sheet SVG salvato",
  sheetPngSaved: "Sheet PNG salvato",
  sheetFailed: "Sheet non riuscito",
  fromTerminal: "Da terminale:",

  eventFailed: (title) => `Errore: ${title}.`,
  eventWaiting: (title) => `${title} ti aspetta.`,
  eventDone: (title) => `Fatto: ${title}.`,
  eventCreditsLow: (credits, limit) => `Crediti Cloud bassi: ${credits} su ${limit}.`,

  cliHelp: [
    "Otto — il polpo-nuvola di Cloudroom",
    "",
    "Uso:",
    "  room-cli mascot show [--svg] [--json]",
    "  room-cli mascot export [--out PATH] [--seed TEXT] [--palette ID] [--mood MOOD] [--style pixel|vector] [--size N] [--bg transparent|COLOR] [--sheet] [--static] [--json]",
    "  room-cli mascot say <testo...> [--mood MOOD] [--json]",
    "  room-cli mascot mood [auto|idle|working|waiting|happy|error]",
    "  room-cli mascot palette [amber|cyber|cloud|ink|sunset|matrix|mono]",
    "  room-cli mascot style [pixel|vector]",
    "  room-cli mascot seed [TESTO]",
    "  room-cli mascot lang [it|en]",
    "  room-cli mascot lock [on|off]",
    "  room-cli mascot silence [MINUTES|off]",
    "",
    "Palette: amber, cyber, cloud, ink, sunset, matrix, mono",
    "Stile: pixel, vector",
    "Umore: auto, idle, working, waiting, happy, error",
    "Lingua: it, en",
  ].join("\n"),
  cliCompanion: (visible) => `Compagno: ${visible ? "visibile" : "nascosto"}`,
  cliPhone: (visible) => `Telefono: ${visible ? "visibile" : "nascosto"}`,
  cliLock: (locked) => `Posizione: ${locked ? "bloccata" : "libera"}`,
  cliLockSet: (locked) => `Posizione ${locked ? "bloccata" : "sbloccata"}`,
  cliPalette: (id, label) => `Palette: ${id} (${label})`,
  cliStyle: (id, label) => `Stile: ${id} (${label})`,
  cliSeed: (seed) => `Seed: ${seed}`,
  cliMood: (value) => `Umore: ${value}`,
  cliQuips: (on) => `Battute: ${on ? "attive" : "spente"}`,
  cliSilenceNone: "Silenzio: no",
  cliSilenceRemaining: (minutes) => `Silenzio: ${minutes}m`,
  cliBubbleNone: "nessuna",
  cliBubble: (text) => `"${text}"`,
  cliBubbleLabel: "Bolla",
  cliMoodAuto: "auto (segue i thread)",
  cliMoodSet: (value) => `Umore impostato: ${value}`,
  cliPaletteSet: (value, label) => `Palette impostata: ${value} (${label})`,
  cliStyleSet: (value, label) => `Stile impostato: ${value} (${label})`,
  cliSeedSet: (value) => `Seed impostato: ${value}`,
  cliLanguageSet: (value) => `Lingua impostata: ${value}`,
  cliSilenceSet: (minutes) => `Silenzio attivo per ${minutes} minuti`,
  cliSilenceCleared: "Silenzio disattivato",
  cliSaid: (text) => `Otto: "${text}"`,
  cliExported: (path, seed, palette, mood) => `Otto esportato in ${path} (${seed}, ${palette}, ${mood})`,
  cliExportedSheet: (path, seed, palette) => `Sheet di Otto esportato in ${path} (${seed}, ${palette})`,
  cliUnknownPalette: (raw, values) => `Palette sconosciuta: "${raw}". Valori: ${values}`,
  cliUnknownMood: (raw, values) => `Umore sconosciuto: "${raw}". Valori: ${values}`,
  cliUnknownStyle: (raw, values) => `Stile sconosciuto: "${raw}". Valori: ${values}`,
  cliUnknownLanguage: (raw, values) => `Lingua sconosciuta: "${raw}". Valori: ${values}`,
  cliUnknownOption: (name) => `Opzione sconosciuta: --${name}`,
  cliOptionNeedsValue: (name) => `--${name} richiede un valore`,
  cliUnknownCommand: (sub) => `Comando sconosciuto: ${sub}`,
  cliUsageSay: "Uso: room-cli mascot say <testo...>",
  cliUsageSilence: "Uso: room-cli mascot silence [minuti|off]",
  cliUsageLock: "Uso: room-cli mascot lock [on|off]",
  cliEmptySpeech: "Otto non ha niente da dire: testo vuoto.",
  cliUnknownState: (kind, raw, values) => `${kind} sconosciuto: "${raw}". Valori: ${values}`,
};

const EN: Strings = {
  overlayAria: (mood) => `Otto, ${mood}. Open companion.`,
  dragTitle: "Otto — drag me",
  dragLockedTitle: "Otto — position locked",
  close: "Close",
  openStudio: "Open studio",
  hideOtto: "Hide Otto",
  silence1h: "Silence 1h",
  resumeQuips: "Resume",
  silenceTitle: "Silence",
  silenceHint: "Pauses automatic quips for an hour.",
  silencePaused: "Automatic quips paused.",
  silencedFor: (minutes) => `Silent ${minutes}m`,
  openThread: "Open thread",
  threadsWaiting: "Waiting for you",
  threadsErrors: "In error",
  threadsWorking: "Working",
  threadLabel: "Thread:",
  summaryWaiting: (n) => `${n} thread${n === 1 ? "" : "s"} waiting for you`,
  summaryErrors: (n) => `${n} thread${n === 1 ? "" : "s"} with errors`,
  summaryWorking: (n) => `${n} thread${n === 1 ? "" : "s"} working`,
  summaryDone: (n) => `${n} thread${n === 1 ? "" : "s"} finished`,
  summaryNone: "No threads working",

  waking: "Waking Otto…",
  eyebrowPixel: "// amber terminal · online",
  eyebrowCyber: "// cloud-node 08 · online",
  eyebrowPlain: "// companion",
  headlinePixel: "Cloud-octopus 3.0 — pixel, eight arms, one goal.",
  headlineCyber: "Cloud-octopus 2.0 — eight arms, one goal.",
  headlinePlain: "The cloud-octopus that lives in your Cloudroom. Eight arms, one goal.",
  moodTitle: "Mood",
  moodHint: "Auto follows your threads: works, waits for you, celebrates or grumbles.",
  auto: "Auto",
  moodNow: (label, summary) => `Now: ${label} — ${summary.toLowerCase()}.`,
  paletteTitle: "Palette",
  styleTitle: "Style",
  styleHint: "Independent of the palette.",
  stylePixel: "Pixel art",
  styleVector: "Vector",
  shapeTitle: "Shape",
  shapeHint: "The seed changes puffs, arms, eyes and accessory. Same seed, same Otto.",
  seedLabel: "Shape seed",
  generate: "Generate",
  dice: "Dice",
  behaviorTitle: "Behavior",
  showCompanion: "Floating companion",
  showCompanionHint: "Otto stays in a corner of the app.",
  autoQuips: "Automatic quips",
  autoQuipsHint: "Comments on thread state changes.",
  showOnMobile: "Show on phone",
  showOnMobileHint: "Otto also appears when you open Cloudroom from your phone.",
  compactMode: "Compact mode",
  compactModeHint: "Shrinks Otto to 48px and fades him out while idle.",
  lockPosition: "Lock position",
  lockPositionHint: "Stops Otto from being dragged by accident. He stays where he is.",
  languageLabel: "Otto's language",
  languageHint: "Quips, panel and CLI commands.",
  resetPosition: "Reset position",
  resetPositionHint: "Puts Otto back in the bottom-right corner.",
  positionReset: "Position reset",
  previewRealSize: "Real size",
  previewRealHint: "How he looks in the overlay.",
  previewNormal: "86px",
  previewCompact: "48px",
  exportSizeLabel: "Export size",
  transparentBackground: "Transparent background",
  transparentHint: "When off, adds the palette's dark backdrop.",
  copySvg: "Copy SVG",
  downloadSvg: "Download SVG",
  downloadPng: "Download PNG",
  sheetLabel: "Sheet",
  downloadSheetSvg: "Download SVG sheet",
  downloadSheetPng: "Download PNG sheet",
  svgCopied: "SVG copied to clipboard",
  copyFailed: "Copy failed",
  svgSaved: "SVG saved",
  downloadFailed: "Download failed",
  creatingPng: "Creating PNG…",
  pngSaved: "PNG saved",
  pngFailed: "PNG failed",
  sheetSvgSaved: "SVG sheet saved",
  sheetPngSaved: "PNG sheet saved",
  sheetFailed: "Sheet failed",
  fromTerminal: "From a terminal:",

  eventFailed: (title) => `Error: ${title}.`,
  eventWaiting: (title) => `${title} is waiting for you.`,
  eventDone: (title) => `Done: ${title}.`,
  eventCreditsLow: (credits, limit) => `Cloud Credits low: ${credits} of ${limit}.`,

  cliHelp: [
    "Otto — Cloudroom's cloud-octopus",
    "",
    "Usage:",
    "  room-cli mascot show [--svg] [--json]",
    "  room-cli mascot export [--out PATH] [--seed TEXT] [--palette ID] [--mood MOOD] [--style pixel|vector] [--size N] [--bg transparent|COLOR] [--sheet] [--static] [--json]",
    "  room-cli mascot say <text...> [--mood MOOD] [--json]",
    "  room-cli mascot mood [auto|idle|working|waiting|happy|error]",
    "  room-cli mascot palette [amber|cyber|cloud|ink|sunset|matrix|mono]",
    "  room-cli mascot style [pixel|vector]",
    "  room-cli mascot seed [TEXT]",
    "  room-cli mascot lang [it|en]",
    "  room-cli mascot lock [on|off]",
    "  room-cli mascot silence [MINUTES|off]",
    "",
    "Palette: amber, cyber, cloud, ink, sunset, matrix, mono",
    "Style: pixel, vector",
    "Mood: auto, idle, working, waiting, happy, error",
    "Language: it, en",
  ].join("\n"),
  cliCompanion: (visible) => `Companion: ${visible ? "visible" : "hidden"}`,
  cliPhone: (visible) => `Phone: ${visible ? "visible" : "hidden"}`,
  cliLock: (locked) => `Position: ${locked ? "locked" : "free"}`,
  cliLockSet: (locked) => `Position ${locked ? "locked" : "unlocked"}`,
  cliPalette: (id, label) => `Palette: ${id} (${label})`,
  cliStyle: (id, label) => `Style: ${id} (${label})`,
  cliSeed: (seed) => `Seed: ${seed}`,
  cliMood: (value) => `Mood: ${value}`,
  cliQuips: (on) => `Quips: ${on ? "on" : "off"}`,
  cliSilenceNone: "Silence: off",
  cliSilenceRemaining: (minutes) => `Silence: ${minutes}m`,
  cliBubbleNone: "none",
  cliBubble: (text) => `"${text}"`,
  cliBubbleLabel: "Bubble",
  cliMoodAuto: "auto (follows threads)",
  cliMoodSet: (value) => `Mood set: ${value}`,
  cliPaletteSet: (value, label) => `Palette set: ${value} (${label})`,
  cliStyleSet: (value, label) => `Style set: ${value} (${label})`,
  cliSeedSet: (value) => `Seed set: ${value}`,
  cliLanguageSet: (value) => `Language set: ${value}`,
  cliSilenceSet: (minutes) => `Silence on for ${minutes} minutes`,
  cliSilenceCleared: "Silence off",
  cliSaid: (text) => `Otto: "${text}"`,
  cliExported: (path, seed, palette, mood) => `Otto exported to ${path} (${seed}, ${palette}, ${mood})`,
  cliExportedSheet: (path, seed, palette) => `Otto sheet exported to ${path} (${seed}, ${palette})`,
  cliUnknownPalette: (raw, values) => `Unknown palette: "${raw}". Values: ${values}`,
  cliUnknownMood: (raw, values) => `Unknown mood: "${raw}". Values: ${values}`,
  cliUnknownStyle: (raw, values) => `Unknown style: "${raw}". Values: ${values}`,
  cliUnknownLanguage: (raw, values) => `Unknown language: "${raw}". Values: ${values}`,
  cliUnknownOption: (name) => `Unknown option: --${name}`,
  cliOptionNeedsValue: (name) => `--${name} requires a value`,
  cliUnknownCommand: (sub) => `Unknown command: ${sub}`,
  cliUsageSay: "Usage: room-cli mascot say <text...>",
  cliUsageSilence: "Usage: room-cli mascot silence [minutes|off]",
  cliUsageLock: "Usage: room-cli mascot lock [on|off]",
  cliEmptySpeech: "Otto has nothing to say: empty text.",
  cliUnknownState: (kind, raw, values) => `Unknown ${kind}: "${raw}". Values: ${values}`,
};

export const STRINGS: Record<Language, Strings> = { it: IT, en: EN };

export function getStrings(lang: Language): Strings {
  return STRINGS[lang] ?? IT;
}
