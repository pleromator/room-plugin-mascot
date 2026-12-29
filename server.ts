// Otto — backend: config, RPC, realtime bubbles, contextual reactions, CLI, and the mascot_say tool.
import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { defineRpcContract, type RoomPluginApi } from "@cloudroom-dev/plugin-sdk";
import { z } from "zod";
import {
  ART_STYLE_IDS,
  MOOD_IDS,
  MOOD_OVERRIDE_IDS,
  OTTO_SHEET_HEIGHT,
  OTTO_SHEET_WIDTH,
  PALETTE_IDS,
  generateOttoSheetSvg,
  generateOttoSvg,
  normalizeArtStyle,
  normalizeMood,
  normalizeMoodOverride,
  normalizePalette,
  normalizeSeed,
  type ArtStyle,
  type Mood,
  type MoodOverride,
  type PaletteId,
} from "./shared/otto";
import { pickQuip } from "./shared/quips";
import { creditsRemaining, isLowCredits } from "./shared/credits";
import {
  LANGUAGE_IDS,
  getStrings,
  moodLabels,
  normalizeLanguage,
  paletteLabels,
  type Language,
  type Strings,
} from "./shared/i18n";

export const configSchema = z.object({
  enabled: z.boolean(),
  showOnMobile: z.boolean(),
  palette: z.enum(PALETTE_IDS),
  artStyle: z.enum(ART_STYLE_IDS),
  seed: z.string(),
  moodOverride: z.enum(MOOD_OVERRIDE_IDS),
  quips: z.boolean(),
  language: z.enum(LANGUAGE_IDS),
  compact: z.boolean(),
  lockPosition: z.boolean(),
});
export type MascotConfig = z.infer<typeof configSchema>;

export const bubbleSchema = z.object({
  id: z.string(),
  text: z.string(),
  mood: z.enum(MOOD_IDS),
  threadId: z.string().nullable(),
  at: z.number(),
});
export type MascotBubble = z.infer<typeof bubbleSchema>;

const configPatchSchema = z.object({
  enabled: z.boolean().optional(),
  showOnMobile: z.boolean().optional(),
  palette: z.enum(PALETTE_IDS).optional(),
  artStyle: z.enum(ART_STYLE_IDS).optional(),
  seed: z.string().trim().min(1).max(64).optional(),
  moodOverride: z.enum(MOOD_OVERRIDE_IDS).optional(),
  quips: z.boolean().optional(),
  language: z.enum(LANGUAGE_IDS).optional(),
  compact: z.boolean().optional(),
  lockPosition: z.boolean().optional(),
});

export const rpcContract = defineRpcContract({
  mascot_get: {
    input: z.null(),
    output: z.object({
      config: configSchema,
      bubble: bubbleSchema.nullable(),
      silentUntil: z.number().nullable(),
    }),
  },
  mascot_set: {
    input: configPatchSchema,
    output: configSchema,
  },
  mascot_silence: {
    input: z.object({ minutes: z.number().int().min(0).max(1440) }),
    output: z.object({ silentUntil: z.number().nullable() }),
  },
});

type RawValues = {
  enabled?: unknown;
  showOnMobile?: unknown;
  palette?: unknown;
  artStyle?: unknown;
  seed?: unknown;
  moodOverride?: unknown;
  quips?: unknown;
  language?: unknown;
  compact?: unknown;
  lockPosition?: unknown;
};

function configFromValues(values: RawValues): MascotConfig {
  return {
    enabled: values.enabled !== false,
    showOnMobile: values.showOnMobile === true,
    palette: normalizePalette(values.palette),
    artStyle: normalizeArtStyle(values.artStyle),
    seed: normalizeSeed(values.seed),
    moodOverride: normalizeMoodOverride(values.moodOverride),
    quips: values.quips !== false,
    language: normalizeLanguage(values.language),
    compact: values.compact === true,
    lockPosition: values.lockPosition === true,
  };
}

const BUBBLE_KEY = "bubble";
const SILENT_KEY = "silentUntil";
const CREDIT_WARN_KEY = "creditWarnAt";
const CONFIG_CHANNEL = "mascot:changed";
const BUBBLE_CHANNEL = "mascot:bubble";
const SILENCE_CHANNEL = "mascot:silence";

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 140);
}

interface TopicThread {
  id: string;
  title?: string | null;
  titleFallback?: string | null;
  parentThreadId?: string | null;
}

function threadTitle(thread: TopicThread): string {
  const raw =
    (thread.title ?? "").trim() ||
    (thread.titleFallback ?? "").trim() ||
    String(thread.id ?? "").slice(0, 8);
  return raw.replace(/\s+/g, " ").slice(0, 48);
}

function isMainThread(thread: TopicThread): boolean {
  return !thread.parentThreadId;
}

function styleLabel(style: ArtStyle, tr: Strings): string {
  return style === "pixel" ? tr.stylePixel : tr.styleVector;
}

function parsePaletteArg(raw: string, tr: Strings): PaletteId {
  if ((PALETTE_IDS as readonly string[]).includes(raw)) return raw as PaletteId;
  throw new Error(tr.cliUnknownPalette(raw, PALETTE_IDS.join(", ")));
}

function parseMoodArg(raw: string, tr: Strings): Mood {
  if ((MOOD_IDS as readonly string[]).includes(raw)) return raw as Mood;
  throw new Error(tr.cliUnknownMood(raw, MOOD_IDS.join(", ")));
}

function parseMoodOverrideArg(raw: string, tr: Strings): MoodOverride {
  if ((MOOD_OVERRIDE_IDS as readonly string[]).includes(raw)) return raw as MoodOverride;
  throw new Error(tr.cliUnknownMood(raw, MOOD_OVERRIDE_IDS.join(", ")));
}

function parseStyleArg(raw: string, tr: Strings): ArtStyle {
  if ((ART_STYLE_IDS as readonly string[]).includes(raw)) return raw as ArtStyle;
  throw new Error(tr.cliUnknownStyle(raw, ART_STYLE_IDS.join(", ")));
}

function parseLanguageArg(raw: string, tr: Strings): Language {
  if ((LANGUAGE_IDS as readonly string[]).includes(raw)) return raw as Language;
  throw new Error(tr.cliUnknownLanguage(raw, LANGUAGE_IDS.join(", ")));
}

interface ParsedArgs {
  flags: Set<string>;
  values: Map<string, string>;
  positionals: string[];
}

class CliError extends Error {}

function parseArgs(
  argv: string[],
  valueOptions: readonly string[],
  flagOptions: readonly string[],
  tr: Strings,
): ParsedArgs {
  const flags = new Set<string>();
  const values = new Map<string, string>();
  const positionals: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index] ?? "";
    if (token === "--") {
      positionals.push(...argv.slice(index + 1));
      break;
    }
    if (token.startsWith("--")) {
      const equals = token.indexOf("=");
      const name = equals === -1 ? token.slice(2) : token.slice(2, equals);
      if (flagOptions.includes(name)) {
        flags.add(name);
        continue;
      }
      if (valueOptions.includes(name)) {
        const value = equals === -1 ? argv[index + 1] : token.slice(equals + 1);
        if (value === undefined) throw new CliError(tr.cliOptionNeedsValue(name));
        values.set(name, value);
        if (equals === -1) index += 1;
        continue;
      }
      throw new CliError(tr.cliUnknownOption(name));
    }
    if (token.startsWith("-") && token.length > 1) throw new CliError(tr.cliUnknownOption(token));
    positionals.push(token);
  }
  return { flags, values, positionals };
}

export default async function plugin(room: RoomPluginApi) {
  room.log.info("Otto si è svegliato");

  const settings = room.settings.define({
    enabled: {
      type: "boolean",
      label: "Mostra Otto / Show Otto",
      description: "Il compagno fluttuante appare nell'app. / Floating companion shown in the app.",
      default: true,
    },
    showOnMobile: {
      type: "boolean",
      label: "Mostra sul telefono / Show on phone",
      description: "Otto appare anche dal cellulare. / Otto also appears on your phone.",
      default: false,
    },
    compact: {
      type: "boolean",
      label: "Modalità compatta / Compact mode",
      description: "Otto a 48px e sbiadito a riposo. / 48px Otto, faded while idle.",
      default: false,
    },
    lockPosition: {
      type: "boolean",
      label: "Blocca posizione / Lock position",
      description: "Impedisce di trascinare Otto. / Prevents dragging Otto.",
      default: false,
    },
    palette: {
      type: "select",
      label: "Palette",
      description: "Colori di Otto. / Otto's colors.",
      options: [...PALETTE_IDS],
      experimental_optionLabels: Object.fromEntries(
        PALETTE_IDS.map((id) => [id, `${paletteLabels("it")[id]} / ${paletteLabels("en")[id]}`]),
      ),
      default: "amber",
    },
    artStyle: {
      type: "select",
      label: "Stile / Style",
      description: "Pixel art o vettoriale, indipendente dalla palette. / Pixel art or vector, independent of palette.",
      options: [...ART_STYLE_IDS],
      experimental_optionLabels: { pixel: "Pixel art", vector: "Vettoriale / Vector" },
      default: "pixel",
    },
    seed: {
      type: "string",
      label: "Seed",
      description: "Seme della forma: stesso seed, stesso Otto. / Shape seed: same seed, same Otto.",
      default: "otto",
    },
    moodOverride: {
      type: "select",
      label: "Umore / Mood",
      description: "Auto segue i thread; altrimenti forza un'espressione. / Auto follows threads; or force a mood.",
      options: [...MOOD_OVERRIDE_IDS],
      experimental_optionLabels: {
        auto: "Auto (live)",
        idle: "A riposo / Idle",
        working: "Al lavoro / Working",
        waiting: "In attesa / Waiting",
        happy: "Contento / Happy",
        error: "Stizzito / Grumpy",
      },
      default: "auto",
    },
    quips: {
      type: "boolean",
      label: "Battute automatiche / Automatic quips",
      description: "Otto commenta i cambi di stato dei thread. / Otto comments on thread state changes.",
      default: true,
    },
    language: {
      type: "select",
      label: "Lingua / Language",
      description: "Battute, pannello e comandi CLI. / Quips, panel and CLI commands.",
      options: [...LANGUAGE_IDS],
      experimental_optionLabels: { it: "Italiano", en: "English" },
      default: "it",
    },
  });

  const getConfig = async (): Promise<MascotConfig> => configFromValues(await settings.get());

  const applyConfig = async (patch: Partial<MascotConfig>): Promise<MascotConfig> => {
    const next = await settings.experimental_set(patch);
    return configFromValues(next);
  };

  settings.onChange((next) => {
    room.realtime.publish(CONFIG_CHANNEL, configFromValues(next));
  });

  const readBubble = async (): Promise<MascotBubble | null> => {
    const raw = await room.storage.kv.get<MascotBubble>(BUBBLE_KEY);
    if (raw === undefined) return null;
    const parsed = bubbleSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  };

  const readSilentUntil = async (): Promise<number | null> => {
    const raw = await room.storage.kv.get<number>(SILENT_KEY);
    return typeof raw === "number" && raw > Date.now() ? raw : null;
  };

  const setSilence = async (minutes: number): Promise<number | null> => {
    if (minutes <= 0) {
      await room.storage.kv.delete(SILENT_KEY);
      room.realtime.publish(SILENCE_CHANNEL, null);
      return null;
    }
    const until = Date.now() + minutes * 60_000;
    await room.storage.kv.set(SILENT_KEY, until);
    room.realtime.publish(SILENCE_CHANNEL, until);
    return until;
  };

  const say = async (text: string, mood: Mood, threadId: string | null): Promise<MascotBubble> => {
    const config = await getConfig();
    const tr = getStrings(config.language);
    const clean = cleanText(text);
    if (clean.length === 0) throw new Error(tr.cliEmptySpeech);
    const bubble: MascotBubble = {
      id: randomUUID().slice(0, 8),
      text: clean,
      mood,
      threadId,
      at: Date.now(),
    };
    await room.storage.kv.set(BUBBLE_KEY, bubble);
    room.realtime.publish(BUBBLE_CHANNEL, bubble);
    return bubble;
  };

  let lastAutoAt = 0;
  const autoSay = async (
    text: string,
    mood: Mood,
    threadId: string | null,
    minGapMs = 0,
  ): Promise<MascotBubble | null> => {
    const config = await getConfig();
    if (!config.quips) return null;
    if ((await readSilentUntil()) !== null) return null;
    const now = Date.now();
    if (minGapMs > 0 && now - lastAutoAt < minGapMs) return null;
    lastAutoAt = now;
    return say(text, mood, threadId);
  };

  const notifyThread = async (
    kind: "failed" | "waiting" | "done",
    thread: TopicThread,
    minGapMs = 0,
  ): Promise<void> => {
    const config = await getConfig();
    const tr = getStrings(config.language);
    const title = threadTitle(thread);
    const text =
      kind === "failed"
        ? tr.eventFailed(title)
        : kind === "waiting"
          ? tr.eventWaiting(title)
          : tr.eventDone(title);
    const mood: Mood = kind === "failed" ? "error" : kind === "waiting" ? "waiting" : "happy";
    await autoSay(text, mood, thread.id ?? null, minGapMs);
  };

  const safely = (task: () => Promise<void>) => {
    void task().catch((error: unknown) => {
      room.log.warn(error instanceof Error ? error.message : String(error));
    });
  };

  // Contextual reactions from real Cloudroom events (top-level threads only).
  room.events.on("thread.failed", ({ thread, notify }) => {
    if (!isMainThread(thread) || notify === false) return;
    safely(() => notifyThread("failed", thread, 4000));
  });
  room.events.on("interaction.pending", ({ thread }) => {
    if (!isMainThread(thread)) return;
    safely(() => notifyThread("waiting", thread, 4000));
  });
  room.events.on("thread.idle", ({ thread, notify }) => {
    if (!isMainThread(thread) || notify === false) return;
    safely(() => notifyThread("done", thread, 8000));
  });

  // Low Cloud Credits watch (local read only, zero Cloud Credits).
  const checkCredits = async (): Promise<void> => {
    const config = await getConfig();
    if (!config.quips || (await readSilentUntil()) !== null) return;
    let usage: Awaited<ReturnType<RoomPluginApi["sdk"]["cloudroom"]["usage"]>>;
    try {
      usage = await room.sdk.cloudroom.usage();
    } catch {
      return;
    }
    const remaining = creditsRemaining(usage);
    const limit = usage.credits_limit;
    if (remaining === null || typeof limit !== "number" || limit <= 0) return;
    if (!isLowCredits(usage)) {
      const last = await room.storage.kv.get<number>(CREDIT_WARN_KEY);
      if (typeof last === "number") await room.storage.kv.delete(CREDIT_WARN_KEY);
      return;
    }
    const last = await room.storage.kv.get<number>(CREDIT_WARN_KEY);
    if (typeof last === "number" && Date.now() - last < 12 * 60 * 60 * 1000) return;
    const tr = getStrings(config.language);
    const text = tr.eventCreditsLow(String(Math.round(remaining)), String(Math.round(limit)));
    const bubble = await autoSay(text, "error", null);
    if (bubble) await room.storage.kv.set(CREDIT_WARN_KEY, Date.now());
  };

  room.background.service("otto-credit-watch", {
    async start(signal) {
      const wait = (ms: number) =>
        new Promise<void>((resolveWait) => {
          if (signal.aborted) {
            resolveWait();
            return;
          }
          let timer: ReturnType<typeof setTimeout>;
          const onAbort = () => {
            clearTimeout(timer);
            resolveWait();
          };
          timer = setTimeout(() => {
            signal.removeEventListener("abort", onAbort);
            resolveWait();
          }, ms);
          signal.addEventListener("abort", onAbort, { once: true });
        });
      await wait(15_000);
      while (!signal.aborted) {
        try {
          await checkCredits();
        } catch (error) {
          room.log.warn(error instanceof Error ? error.message : String(error));
        }
        await wait(5 * 60 * 1000);
      }
    },
  });

  room.rpc.register(rpcContract, {
    mascot_get: async () => ({
      config: await getConfig(),
      bubble: await readBubble(),
      silentUntil: await readSilentUntil(),
    }),
    mascot_set: (patch) => applyConfig(patch),
    mascot_silence: async ({ minutes }) => ({ silentUntil: await setSilence(minutes) }),
  });

  // Let agents hand Otto a line for the companion bubble.
  room.agents.registerTool({
    name: "mascot_say",
    description:
      "Make Otto, the Cloudroom cloud-octopus companion, say one short line in his speech bubble. Use sparingly for a notable win, a blocker, or a light joke.",
    instructions:
      "Use mascot_say sparingly: one short line (max 140 chars) in the user's language when something notable happens. Otto's voice is terse, direct, a little dry. Never narrate routine steps.",
    presentation: {
      label: { pending: "Otto sta scrivendo", completed: "Otto ha parlato" },
    },
    parameters: z.object({
      text: z.string().trim().min(1).max(140),
      mood: z.enum(MOOD_IDS).optional(),
    }),
    async execute({ text, mood }, ctx) {
      const bubble = await say(text, normalizeMood(mood ?? "happy"), ctx.threadId);
      return `Otto dice: "${bubble.text}"`;
    },
  });

  room.agents.configure(() => ({
    tools: ["mascot_say"],
    skills: ["otto"],
    instructions:
      "Otto, the cloud-octopus companion, lives in this Cloudroom. Use mascot_say sparingly for one short, dry line in the user's language when something notable happens (task done, blocker, small joke).",
  }));

  const jsonResult = (argv: string[], payload: unknown, text: string) => ({
    exitCode: 0,
    stdout: argv.includes("--json") ? JSON.stringify(payload, null, 2) : text,
  });

  room.cli.register({
    name: "mascot",
    summary: "Otto, il polpo-nuvola di Cloudroom",
    commands: [
      { name: "show", summary: "Mostra stato e configurazione di Otto", usage: "room-cli mascot show [--svg] [--json]" },
      {
        name: "export",
        summary: "Esporta Otto in SVG (o sheet dei 5 umori)",
        usage:
          "room-cli mascot export [--out PATH] [--seed TEXT] [--palette ID] [--mood MOOD] [--style pixel|vector] [--size N] [--bg transparent|COLOR] [--sheet] [--static] [--json]",
      },
      { name: "say", summary: "Fai dire qualcosa a Otto nel fumetto", usage: "room-cli mascot say <testo...> [--mood MOOD] [--json]" },
      { name: "mood", summary: "Leggi o imposta l'umore", usage: "room-cli mascot mood [auto|idle|working|waiting|happy|error]" },
      { name: "palette", summary: "Leggi o imposta la palette", usage: "room-cli mascot palette [amber|cyber|cloud|ink|sunset|matrix|mono]" },
      { name: "style", summary: "Leggi o imposta lo stile (pixel o vettoriale)", usage: "room-cli mascot style [pixel|vector]" },
      { name: "seed", summary: "Leggi o imposta il seed della forma", usage: "room-cli mascot seed [TESTO]" },
      { name: "lang", summary: "Leggi o imposta la lingua di Otto", usage: "room-cli mascot lang [it|en]" },
      { name: "lock", summary: "Blocca o sblocca la posizione di Otto", usage: "room-cli mascot lock [on|off]" },
      { name: "silence", summary: "Silenzia le battute automatiche per N minuti", usage: "room-cli mascot silence [MINUTES|off]" },
    ],
    async run(argv, ctx) {
      let config = await getConfig();
      let tr = getStrings(config.language);
      const wantsJson = argv.includes("--json");
      const fail = (message: string) => ({
        exitCode: 1,
        ...(wantsJson ? { stdout: JSON.stringify({ ok: false, error: { code: "invalid_value", message } }, null, 2) } : {}),
        stderr: `${message}\n`,
      });

      try {
        const [subcommand, ...rest] = argv;
        if (!subcommand || subcommand === "help" || subcommand === "--help" || subcommand === "-h") {
          return { exitCode: 0, stdout: tr.cliHelp };
        }

        if (subcommand === "show") {
          const args = parseArgs(rest, [], ["svg", "json", "static"], tr);
          const bubble = await readBubble();
          const silentUntil = await readSilentUntil();
          const mood: Mood = config.moodOverride === "auto" ? "idle" : normalizeMood(config.moodOverride);
          const style = config.artStyle;
          if (args.flags.has("svg")) {
            return {
              exitCode: 0,
              stdout: generateOttoSvg({
                seed: config.seed,
                palette: config.palette,
                style,
                mood,
                animated: !args.flags.has("static"),
                size: 512,
              }),
            };
          }
          if (args.flags.has("json")) {
            return jsonResult(
              ["--json"],
              {
                config,
                bubble,
                silentUntil,
                mood,
                quip: pickQuip(mood, config.seed, 0, config.language),
              },
              "",
            );
          }
          const labels = moodLabels(config.language);
          const moodLine =
            config.moodOverride === "auto"
              ? tr.cliMood(tr.cliMoodAuto)
              : `${config.moodOverride} (${labels[mood]})`;
          const silenceLine =
            silentUntil !== null
              ? tr.cliSilenceRemaining(Math.max(1, Math.ceil((silentUntil - Date.now()) / 60000)))
              : tr.cliSilenceNone;
          const lines = [
            tr.cliCompanion(config.enabled),
            tr.cliPhone(config.showOnMobile),
            tr.cliLock(config.lockPosition),
            tr.cliPalette(config.palette, paletteLabels(config.language)[config.palette]),
            tr.cliStyle(style, styleLabel(style, tr)),
            tr.cliSeed(config.seed),
            moodLine,
            tr.cliQuips(config.quips),
            silenceLine,
            `${tr.cliBubbleLabel}: ${bubble ? tr.cliBubble(bubble.text) : tr.cliBubbleNone}`,
            `Otto: ${pickQuip(mood, config.seed, 0, config.language)}`,
          ];
          return { exitCode: 0, stdout: lines.join("\n") };
        }

        if (subcommand === "export") {
          const args = parseArgs(
            rest,
            ["out", "seed", "palette", "mood", "style", "size", "bg"],
            ["static", "json", "sheet"],
            tr,
          );
          const seed = args.values.has("seed") ? normalizeSeed(args.values.get("seed")) : config.seed;
          const palette = args.values.has("palette")
            ? parsePaletteArg(args.values.get("palette") ?? "", tr)
            : config.palette;
          const style = args.values.has("style")
            ? parseStyleArg(args.values.get("style") ?? "", tr)
            : config.artStyle;
          const mood = args.values.has("mood")
            ? parseMoodArg(args.values.get("mood") ?? "", tr)
            : config.moodOverride === "auto"
              ? "idle"
              : normalizeMood(config.moodOverride);
          let size = 512;
          if (args.values.has("size")) {
            const parsed = Number(args.values.get("size"));
            if (!Number.isInteger(parsed) || parsed < 32 || parsed > 4096) {
              throw new CliError(tr.cliUnknownState("size", args.values.get("size") ?? "", "32..4096"));
            }
            size = parsed;
          }
          const rawBg = args.values.get("bg");
          const background =
            rawBg === undefined || rawBg === "transparent" || rawBg === "none" ? null : rawBg;
          const sheet = args.flags.has("sheet");
          const svg = sheet
            ? generateOttoSheetSvg({
                seed,
                palette,
                style,
                animated: false,
                background,
                uid: "cli",
              })
            : generateOttoSvg({
                seed,
                palette,
                style,
                mood,
                animated: !args.flags.has("static"),
                size,
                background,
                uid: "cli",
              });
          const out = args.values.get("out") ?? (sheet ? "otto-sheet.svg" : "otto.svg");
          const target = resolve(ctx.cwd ?? process.cwd(), out);
          if (out === "-") return { exitCode: 0, stdout: svg };
          await writeFile(target, svg, "utf8");
          const payload = sheet
            ? { path: target, seed, palette, style, sheet: true, width: OTTO_SHEET_WIDTH, height: OTTO_SHEET_HEIGHT, bytes: Buffer.byteLength(svg) }
            : { path: target, seed, palette, style, mood, size, bytes: Buffer.byteLength(svg) };
          const text = sheet
            ? tr.cliExportedSheet(target, seed, palette)
            : tr.cliExported(target, seed, palette, mood);
          return jsonResult(args.flags.has("json") ? ["--json"] : [], payload, text);
        }

        if (subcommand === "say") {
          const args = parseArgs(rest, ["mood"], ["json"], tr);
          const text = args.positionals.join(" ").trim();
          if (!text) throw new CliError(tr.cliUsageSay);
          const mood = args.values.has("mood") ? parseMoodArg(args.values.get("mood") ?? "", tr) : "happy";
          const bubble = await say(text, mood, ctx.threadId ?? null);
          return jsonResult(args.flags.has("json") ? ["--json"] : [], bubble, tr.cliSaid(bubble.text));
        }

        if (subcommand === "mood") {
          const args = parseArgs(rest, [], ["json"], tr);
          if (args.positionals.length === 0) {
            return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliMood(config.moodOverride));
          }
          const value = parseMoodOverrideArg(args.positionals[0] ?? "", tr);
          config = await applyConfig({ moodOverride: value });
          tr = getStrings(config.language);
          return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliMoodSet(value));
        }

        if (subcommand === "palette") {
          const args = parseArgs(rest, [], ["json"], tr);
          if (args.positionals.length === 0) {
            return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliPalette(config.palette, paletteLabels(config.language)[config.palette]));
          }
          const value = parsePaletteArg(args.positionals[0] ?? "", tr);
          config = await applyConfig({ palette: value });
          tr = getStrings(config.language);
          return jsonResult(
            args.flags.has("json") ? ["--json"] : [],
            config,
            tr.cliPaletteSet(value, paletteLabels(config.language)[value]),
          );
        }

        if (subcommand === "style") {
          const args = parseArgs(rest, [], ["json"], tr);
          if (args.positionals.length === 0) {
            return jsonResult(
              args.flags.has("json") ? ["--json"] : [],
              config,
              tr.cliStyle(config.artStyle, styleLabel(config.artStyle, tr)),
            );
          }
          const value = parseStyleArg(args.positionals[0] ?? "", tr);
          config = await applyConfig({ artStyle: value });
          tr = getStrings(config.language);
          return jsonResult(
            args.flags.has("json") ? ["--json"] : [],
            config,
            tr.cliStyleSet(value, styleLabel(value, tr)),
          );
        }

        if (subcommand === "seed") {
          const args = parseArgs(rest, [], ["json"], tr);
          if (args.positionals.length === 0) {
            return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliSeed(config.seed));
          }
          const value = normalizeSeed(args.positionals.join(" "));
          config = await applyConfig({ seed: value });
          tr = getStrings(config.language);
          return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliSeedSet(value));
        }

        if (subcommand === "lang") {
          const args = parseArgs(rest, [], ["json"], tr);
          if (args.positionals.length === 0) {
            return jsonResult(args.flags.has("json") ? ["--json"] : [], config, config.language);
          }
          const value = parseLanguageArg(args.positionals[0] ?? "", tr);
          config = await applyConfig({ language: value });
          tr = getStrings(config.language);
          return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliLanguageSet(value));
        }

        if (subcommand === "lock") {
          const args = parseArgs(rest, [], ["json"], tr);
          if (args.positionals.length === 0) {
            return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliLock(config.lockPosition));
          }
          const raw = (args.positionals[0] ?? "").toLowerCase();
          if (!["on", "off", "true", "false", "1", "0"].includes(raw)) {
            throw new CliError(tr.cliUsageLock);
          }
          const locked = raw === "on" || raw === "true" || raw === "1";
          config = await applyConfig({ lockPosition: locked });
          tr = getStrings(config.language);
          return jsonResult(args.flags.has("json") ? ["--json"] : [], config, tr.cliLockSet(locked));
        }

        if (subcommand === "silence") {
          const args = parseArgs(rest, [], ["json"], tr);
          if (args.positionals.length === 0) {
            const silentUntil = await readSilentUntil();
            const payload = { silentUntil };
            const text =
              silentUntil !== null
                ? tr.cliSilenceRemaining(Math.max(1, Math.ceil((silentUntil - Date.now()) / 60000)))
                : tr.cliSilenceNone;
            return jsonResult(args.flags.has("json") ? ["--json"] : [], payload, text);
          }
          const raw = (args.positionals[0] ?? "").toLowerCase();
          let minutes: number;
          if (raw === "off" || raw === "0" || raw === "no") minutes = 0;
          else {
            const parsed = Number(raw);
            if (!Number.isInteger(parsed) || parsed < 1 || parsed > 1440) {
              throw new CliError(tr.cliUsageSilence);
            }
            minutes = parsed;
          }
          const silentUntil = await setSilence(minutes);
          const text = minutes > 0 ? tr.cliSilenceSet(minutes) : tr.cliSilenceCleared;
          return jsonResult(args.flags.has("json") ? ["--json"] : [], { silentUntil }, text);
        }

        throw new CliError(`${tr.cliUnknownCommand(subcommand)}\n\n${tr.cliHelp}`);
      } catch (error) {
        return fail(error instanceof Error ? error.message : String(error));
      }
    },
  });

  room.onDispose(() => {
    room.log.info("Otto va a dormire");
  });
}
