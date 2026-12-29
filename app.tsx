// Otto — frontend: floating companion overlay + the Otto studio page.
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  definePluginApp,
  experimental_copyToClipboard,
  experimental_saveFile,
  experimental_usePluginId,
  experimental_useSidebarThreads,
  useRealtime,
  useRoomContext,
  useRoomNavigate,
  useRpc,
} from "@cloudroom-dev/plugin-sdk/app";
import type { MascotBubble, MascotConfig, rpcContract } from "./server";
import {
  ART_STYLE_IDS,
  OTTO_SHEET_HEIGHT,
  OTTO_SHEET_WIDTH,
  PALETTES,
  PALETTE_IDS,
  generateOttoSheetSvg,
  generateOttoSvg,
  normalizeArtStyle,
  normalizeMood,
  normalizeSeed,
  type Mood,
  type PaletteId,
} from "./shared/otto";
import { pickQuip } from "./shared/quips";
import { getStrings, moodLabels, normalizeLanguage, paletteLabels, type Strings } from "./shared/i18n";
import { assignArmStates } from "./shared/reactions";
import { isMobileDevice } from "./shared/viewport";
import { hideThreadToasts } from "./shared/toast";

const MOOD_TONE: Record<Mood, string> = {
  idle: "#94a3b8",
  working: "#3b82f6",
  waiting: "#f59e0b",
  happy: "#22c55e",
  error: "#ef4444",
};

function useMascotConfig() {
  const rpc = useRpc<typeof rpcContract>();
  const [config, setConfig] = useState<MascotConfig | null>(null);
  const [bubble, setBubble] = useState<MascotBubble | null>(null);
  const [silentUntil, setSilentUntil] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    rpc
      .call("mascot_get")
      .then((res) => {
        setConfig(res.config);
        setBubble(res.bubble);
        setSilentUntil(res.silentUntil);
        setError(null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  }, [rpc]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useRealtime("mascot:changed", (payload) => {
    setConfig(payload as MascotConfig);
  });

  useRealtime("mascot:bubble", (payload) => {
    setBubble(payload as MascotBubble);
  });

  useRealtime("mascot:silence", (payload) => {
    setSilentUntil(typeof payload === "number" ? payload : null);
  });

  const save = useCallback(
    async (patch: Partial<MascotConfig>) => {
      setConfig((prev) => (prev ? { ...prev, ...patch } : prev));
      try {
        const next = await rpc.call("mascot_set", patch);
        setConfig(next);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        refresh();
      }
    },
    [rpc, refresh],
  );

  const silence = useCallback(
    async (minutes: number) => {
      try {
        const res = await rpc.call("mascot_silence", { minutes });
        setSilentUntil(res.silentUntil);
        setError(null);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [rpc],
  );

  return { config, bubble, save, silence, silentUntil, error };
}

function useSilenced(silentUntil: number | null): boolean {
  const [silenced, setSilenced] = useState(() => silentUntil !== null && silentUntil > Date.now());
  useEffect(() => {
    const check = () => setSilenced(silentUntil !== null && silentUntil > Date.now());
    check();
    if (silentUntil === null) return;
    const timer = setInterval(check, 15000);
    return () => clearInterval(timer);
  }, [silentUntil]);
  return silenced;
}

function useLiveSummary() {
  const state = experimental_useSidebarThreads();
  const { threadId } = useRoomContext();
  const armSlotsRef = useRef<Record<string, number>>({});

  return useMemo(() => {
    const allThreads = state.threads.filter((thread) => !thread.isHidden);
    const assignment = assignArmStates(allThreads, armSlotsRef.current);
    armSlotsRef.current = assignment.slots;
    const threads = allThreads;
    const waitingList = threads.filter((thread) => thread.hasPendingInteraction);
    const errorList = threads.filter(
      (thread) => thread.status === "error" || thread.indicator === "unread-error",
    );
    const workingList = threads.filter(
      (thread) =>
        !thread.hasPendingInteraction &&
        (thread.status === "active" ||
          thread.status === "starting" ||
          thread.status === "stopping" ||
          thread.status === "pending"),
    );
    const doneList = threads.filter((thread) => thread.indicator === "unread-success");

    let mood: Mood = "idle";
    if (waitingList.length > 0) mood = "waiting";
    else if (errorList.length > 0) mood = "error";
    else if (workingList.length > 0) mood = "working";
    else if (doneList.length > 0) mood = "happy";

    const current = threadId ? (threads.find((thread) => thread.id === threadId) ?? null) : null;

    return {
      mood,
      working: workingList.length,
      waiting: waitingList.length,
      errors: errorList.length,
      done: doneList.length,
      current,
      waitingList,
      errorList,
      workingList,
      armStates: assignment.states,
    };
  }, [state.threads, threadId]);
}

function statusSummary(live: ReturnType<typeof useLiveSummary>, tr: Strings): string {
  if (live.waiting > 0) return tr.summaryWaiting(live.waiting);
  if (live.errors > 0) return tr.summaryErrors(live.errors);
  if (live.working > 0) return tr.summaryWorking(live.working);
  if (live.done > 0) return tr.summaryDone(live.done);
  return tr.summaryNone;
}

function readMobile(): boolean {
  if (typeof window === "undefined") return false;
  const coarse =
    typeof window.matchMedia === "function" ? window.matchMedia("(pointer: coarse)").matches : false;
  return isMobileDevice({
    width: window.innerWidth,
    coarsePointer: coarse,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
  });
}

function useMobile(): boolean {
  const [mobile, setMobile] = useState(readMobile);
  useEffect(() => {
    const update = () => setMobile(readMobile());
    window.addEventListener("resize", update);
    const media = typeof window.matchMedia === "function" ? window.matchMedia("(pointer: coarse)") : null;
    media?.addEventListener?.("change", update);
    return () => {
      window.removeEventListener("resize", update);
      media?.removeEventListener?.("change", update);
    };
  }, []);
  return mobile;
}

function useOttoStrings(config: MascotConfig | null) {
  const lang = normalizeLanguage(config?.language);
  return useMemo(
    () => ({
      lang,
      tr: getStrings(lang),
      labels: moodLabels(lang),
      paletteNames: paletteLabels(lang),
    }),
    [lang],
  );
}

function OttoOverlay() {
  const { config, bubble, save, silence, silentUntil } = useMascotConfig();
  const live = useLiveSummary();
  const navigate = useRoomNavigate();
  const pluginId = experimental_usePluginId();
  const mobile = useMobile();
  const { lang, tr, labels } = useOttoStrings(config);
  const silenced = useSilenced(silentUntil);
  const [cardOpen, setCardOpen] = useState(false);
  const [activeBubble, setActiveBubble] = useState<MascotBubble | null>(null);
  const [quip, setQuip] = useState<{ text: string; mood: Mood; at: number } | null>(null);
  const [position, setPosition] = useState<{ right: number; bottom: number } | null>(null);
  const [hovered, setHovered] = useState(false);
  const lastMoodRef = useRef<Mood | null>(null);
  const lastQuipRef = useRef(0);
  const quipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startRight: number;
    startBottom: number;
    moved: boolean;
  } | null>(null);
  const draggedRef = useRef(false);

  useEffect(() => hideThreadToasts(), []);

  const size = config?.compact ? 48 : 86;
  const artStyle = normalizeArtStyle(config?.artStyle);
  const displayMood: Mood = activeBubble
    ? activeBubble.mood
    : config && config.moodOverride !== "auto"
      ? normalizeMood(config.moodOverride)
      : live.mood;

  const armKey = useMemo(
    () => (config?.moodOverride === "auto" ? live.armStates.join(",") : "auto"),
    [config?.moodOverride, live.armStates],
  );

  const svg = useMemo(
    () =>
      generateOttoSvg({
        seed: config?.seed ?? "otto",
        palette: config?.palette ?? "amber",
        style: artStyle,
        mood: displayMood,
        arms: armKey === "auto" ? undefined : armKey.split(","),
        animated: true,
        size: "100%",
        uid: "overlay",
      }),
    [config?.seed, config?.palette, artStyle, displayMood, armKey],
  );

  const clampPosition = useCallback(
    (right: number, bottom: number) => {
      const maxRight = Math.max(4, window.innerWidth - size - 16);
      const maxBottom = Math.max(4, window.innerHeight - size - 16);
      return {
        right: Math.min(Math.max(right, 4), maxRight),
        bottom: Math.min(Math.max(bottom, 4), maxBottom),
      };
    },
    [size],
  );

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(`otto-position-${pluginId}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { right?: unknown; bottom?: unknown };
      if (typeof parsed.right === "number" && typeof parsed.bottom === "number") {
        setPosition(clampPosition(parsed.right, parsed.bottom));
      }
    } catch {
      // Ignore malformed stored positions.
    }
  }, [pluginId, clampPosition]);

  useEffect(() => {
    if (!position) return;
    try {
      window.localStorage.setItem(`otto-position-${pluginId}`, JSON.stringify(position));
    } catch {
      // Storage can be unavailable; dragging still works for this session.
    }
  }, [position, pluginId]);

  useEffect(() => {
    const onResize = () => {
      setPosition((previous) => (previous ? clampPosition(previous.right, previous.bottom) : previous));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [clampPosition]);

  useEffect(() => {
    const onReset = () => {
      setPosition(null);
      try {
        window.localStorage.removeItem(`otto-position-${pluginId}`);
      } catch {
        // Ignore storage errors.
      }
    };
    window.addEventListener("otto-position-reset", onReset);
    return () => window.removeEventListener("otto-position-reset", onReset);
  }, [pluginId]);

  const showQuip = useCallback((text: string, mood: Mood, duration: number) => {
    setQuip({ text, mood, at: Date.now() });
    if (quipTimer.current) clearTimeout(quipTimer.current);
    quipTimer.current = setTimeout(() => setQuip(null), duration);
  }, []);

  useEffect(
    () => () => {
      if (quipTimer.current) clearTimeout(quipTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!bubble) return;
    const age = Date.now() - bubble.at;
    if (age > 15000) return;
    setActiveBubble(bubble);
    const remaining = Math.max(1500, 10000 - age);
    const timer = setTimeout(() => {
      setActiveBubble((current) => (current?.id === bubble.id ? null : current));
    }, remaining);
    return () => clearTimeout(timer);
  }, [bubble]);

  useEffect(() => {
    if (silenced) setQuip(null);
  }, [silenced]);

  useEffect(() => {
    const previous = lastMoodRef.current;
    lastMoodRef.current = live.mood;
    if (previous === null || previous === live.mood) return;
    if (!config?.enabled || !config?.quips || silenced) {
      setQuip(null);
      return;
    }
    if (live.mood === "idle") {
      setQuip(null);
      return;
    }
    const now = Date.now();
    if (now - lastQuipRef.current < 8000) return;
    lastQuipRef.current = now;
    showQuip(pickQuip(live.mood, config.seed, Math.floor(now / 1000) % 7, lang), live.mood, 7000);
  }, [live.mood, config?.enabled, config?.quips, config?.language, config?.seed, silenced, lang, showQuip]);

  useEffect(() => {
    if (!cardOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setCardOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCardOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [cardOpen]);

  const handlePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    if (config?.lockPosition) {
      draggedRef.current = false;
      return;
    }
    const current = position ?? { right: 16, bottom: 16 };
    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startRight: current.right,
      startBottom: current.bottom,
      moved: false,
    };
    draggedRef.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    drag.moved = true;
    draggedRef.current = true;
    setPosition(clampPosition(drag.startRight - dx, drag.startBottom - dy));
  };

  const handlePointerEnd = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragStateRef.current = null;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }
    if (!drag.moved) return;
    setPosition((previous) => {
      if (!previous) return previous;
      const width = window.innerWidth;
      const height = window.innerHeight;
      const margin = 16;
      const maxRight = Math.max(margin, width - size - margin);
      const maxBottom = Math.max(margin, height - size - margin);
      const corners = [
        { right: margin, bottom: margin },
        { right: maxRight, bottom: margin },
        { right: margin, bottom: maxBottom },
        { right: maxRight, bottom: maxBottom },
      ];
      let best = previous;
      let bestDistance = 120;
      for (const corner of corners) {
        const distance = Math.hypot(previous.right - corner.right, previous.bottom - corner.bottom);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = corner;
        }
      }
      return best;
    });
  };

  if (!config || !config.enabled) return null;
  if (mobile && !config.showOnMobile) return null;

  const bubbleText =
    activeBubble?.text ?? (!cardOpen && config.quips && !silenced ? (quip?.text ?? null) : null);
  const bubbleThreadId =
    activeBubble && bubbleText === activeBubble.text ? activeBubble.threadId : null;
  const palette = PALETTES[config.palette];
  const pixel = artStyle === "pixel";
  const cyber = !pixel && palette.fx === "cyber";
  const digital = pixel || cyber;
  const glow = palette.glow ?? palette.ink;
  const widgetFilter = digital
    ? `drop-shadow(0 0 ${pixel ? 7 : 10}px ${glow}99) drop-shadow(0 8px 16px rgba(0,0,0,.35))`
    : "drop-shadow(0 8px 16px rgba(0,0,0,.18))";
  const idleFaded = displayMood === "idle" && !bubbleText && !cardOpen && !hovered;
  const bubbleClass = `flex max-w-[260px] items-start gap-2 rounded-2xl border border-border bg-card px-3 py-2 text-xs leading-snug text-card-foreground shadow-lg ${
    digital ? "font-mono" : ""
  }`;
  const bubbleStyle = {
    pointerEvents: "auto" as const,
    background: pixel ? palette.cloudShade : undefined,
    borderRadius: pixel ? 4 : undefined,
    borderColor: digital ? `${glow}${pixel ? "cc" : "88"}` : undefined,
    color: pixel ? palette.ink : undefined,
    boxShadow: digital ? `0 0 22px ${glow}38, 0 12px 30px rgba(0,0,0,.35)` : undefined,
  };
  const bubbleBody = (
    <>
      <span
        aria-hidden="true"
        className="mt-1.5 size-2 shrink-0 rounded-full"
        style={{ background: MOOD_TONE[displayMood], boxShadow: digital ? `0 0 8px ${glow}` : undefined }}
      />
      <span className="break-words">{bubbleText}</span>
    </>
  );

  const renderThreadList = (
    title: string,
    list: readonly { id: string; displayTitle: string }[],
  ) => {
    if (list.length === 0) return null;
    return (
      <div className="mt-3">
        <p
          className={`text-[10px] font-medium uppercase tracking-wide text-muted-foreground ${
            digital ? "font-mono" : ""
          }`}
        >
          {title}
        </p>
        <div className="mt-1 max-h-20 space-y-1 overflow-y-auto">
          {list.slice(0, 4).map((thread) => (
            <button
              key={thread.id}
              type="button"
              title={tr.openThread}
              onClick={() => {
                setCardOpen(false);
                navigate.toThread(thread.id);
              }}
              className={`block w-full truncate rounded-lg border border-border px-2 py-1 text-left text-xs text-foreground hover:bg-secondary ${
                digital ? "font-mono" : ""
              }`}
              style={digital ? { borderColor: `${glow}44` } : undefined}
            >
              {thread.displayTitle}
            </button>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      style={{
        position: "fixed",
        right: position?.right ?? 16,
        bottom: position?.bottom ?? 16,
        zIndex: 60,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 8,
        pointerEvents: "none",
        opacity: idleFaded ? 0.55 : 1,
        transition: "opacity 220ms ease",
      }}
    >
      {bubbleText ? (
        bubbleThreadId ? (
          <button
            type="button"
            title={tr.openThread}
            onClick={() => navigate.toThread(bubbleThreadId)}
            className={`${bubbleClass} text-left transition-[filter] hover:brightness-110`}
            style={{ ...bubbleStyle, cursor: "pointer" }}
          >
            {bubbleBody}
          </button>
        ) : (
          <div role="status" className={bubbleClass} style={bubbleStyle}>
            {bubbleBody}
          </div>
        )
      ) : null}

      {cardOpen ? (
        <div
          className="w-[272px] rounded-2xl border border-border bg-card p-4 text-sm text-card-foreground shadow-xl"
          style={{
            pointerEvents: "auto",
            background: pixel ? palette.cloudShade : undefined,
            borderRadius: pixel ? 4 : undefined,
            borderColor: digital ? `${glow}${pixel ? "aa" : "77"}` : undefined,
            color: pixel ? palette.ink : undefined,
            boxShadow: digital ? `0 0 32px ${glow}2e, 0 18px 40px rgba(0,0,0,.4)` : undefined,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p
                className={
                  digital
                    ? "font-mono text-base font-bold uppercase leading-none tracking-[0.22em] text-foreground"
                    : "text-base font-semibold leading-none text-foreground"
                }
                style={pixel ? { color: palette.ink } : undefined}
              >
                Otto
              </p>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full"
                  style={{ background: MOOD_TONE[displayMood] }}
                />
                {labels[displayMood]}
              </p>
            </div>
            <button
              type="button"
              aria-label={tr.close}
              onClick={() => setCardOpen(false)}
              className="-mr-1 -mt-1 grid size-7 place-items-center rounded-lg text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              ×
            </button>
          </div>
          <p className={`mt-3 text-xs text-muted-foreground ${digital ? "font-mono" : ""}`}>
            {statusSummary(live, tr)}
          </p>
          {live.current ? (
            <p className="mt-1 truncate text-xs text-muted-foreground">
              {tr.threadLabel} <span className="text-foreground">{live.current.displayTitle}</span>
            </p>
          ) : null}
          {renderThreadList(tr.threadsWaiting, live.waitingList)}
          {renderThreadList(tr.threadsErrors, live.errorList)}
          {renderThreadList(tr.threadsWorking, live.workingList)}
          {activeBubble ? (
            <p
              className="mt-3 border-l-2 pl-2.5 text-xs italic text-foreground"
              style={{ borderColor: palette.body }}
            >
              “{activeBubble.text}”
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCardOpen(false);
                navigate.toPluginPanel("otto");
              }}
              className="rounded-lg bg-primary px-2.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              style={pixel ? { background: palette.body, color: palette.cloudShade } : undefined}
            >
              {tr.openStudio}
            </button>
            <button
              type="button"
              onClick={() => void silence(silenced ? 0 : 60)}
              className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
              style={digital ? { borderColor: `${glow}55` } : undefined}
            >
              {silenced ? tr.resumeQuips : tr.silence1h}
            </button>
            <button
              type="button"
              onClick={() => {
                setCardOpen(false);
                void save({ enabled: false });
              }}
              className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
              style={digital ? { borderColor: `${glow}55` } : undefined}
            >
              {tr.hideOtto}
            </button>
          </div>
        </div>
      ) : null}

      <button
        type="button"
        aria-label={tr.overlayAria(labels[displayMood])}
        title={config.lockPosition ? tr.dragLockedTitle : tr.dragTitle}
        onClick={() => {
          if (draggedRef.current) {
            draggedRef.current = false;
            return;
          }
          setCardOpen((open) => !open);
        }}
        onMouseEnter={() => {
          setHovered(true);
          if (config.quips && !silenced && !activeBubble && !cardOpen && !quip) {
            showQuip(pickQuip(displayMood, config.seed, 97, lang), displayMood, 4500);
          }
        }}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="grid touch-none select-none place-items-center rounded-full border-0 bg-transparent p-0 transition-transform duration-150 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary active:cursor-grabbing"
        style={{
          width: size,
          height: size,
          pointerEvents: "auto",
          cursor: config.lockPosition ? "default" : "grab",
          filter: widgetFilter,
        }}
      >
        <span
          aria-hidden="true"
          className="block"
          style={{ width: size, height: size }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </button>
    </div>
  );
}

function fileSlug(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  return slug.length > 0 ? slug : "otto";
}

function randomSeed(): string {
  const words = ["polpo", "nuvola", "inchiostro", "braccio", "commit", "terminale", "onda", "conchiglia"];
  const word = words[Math.floor(Math.random() * words.length)] ?? "otto";
  const number = Math.floor(100 + Math.random() * 900);
  return `${word}-${number}`;
}

function renderPng(svg: string, width: number, height = width): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    const image = new Image();
    image.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) {
          reject(new Error("Canvas non disponibile"));
          return;
        }
        context.drawImage(image, 0, 0, width, height);
        canvas.toBlob((blob) => {
          URL.revokeObjectURL(url);
          if (blob) resolve(blob);
          else reject(new Error("PNG non creato"));
        }, "image/png");
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("SVG non caricato"));
    };
    image.src = url;
  });
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-border bg-background px-3 py-2.5 text-left transition-colors hover:bg-secondary/60"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <span
        aria-hidden="true"
        className="relative h-5 w-9 shrink-0 rounded-full transition-colors"
        style={{
          background: checked
            ? "var(--primary)"
            : "color-mix(in oklab, var(--muted-foreground) 35%, transparent)",
        }}
      >
        <span
          className="absolute left-0.5 top-0.5 size-4 rounded-full bg-white shadow transition-transform"
          style={{ transform: checked ? "translateX(16px)" : "translateX(0)" }}
        />
      </span>
    </button>
  );
}

const EXPORT_SIZES = [256, 512, 1024, 2048] as const;

function StudioPage() {
  const { config, save, silence, silentUntil, error } = useMascotConfig();
  const live = useLiveSummary();
  const silenced = useSilenced(silentUntil);
  const pluginId = experimental_usePluginId();
  const { tr, labels, paletteNames } = useOttoStrings(config);
  const [seedDraft, setSeedDraft] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [exportSize, setExportSize] = useState<number>(512);
  const [transparent, setTransparent] = useState(true);

  useEffect(() => {
    if (config) setSeedDraft(config.seed);
  }, [config?.seed]);

  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(null), 3500);
    return () => clearTimeout(timer);
  }, [status]);

  const previewMood: Mood = config
    ? config.moodOverride === "auto"
      ? live.mood
      : normalizeMood(config.moodOverride)
    : "idle";

  const artStyle = normalizeArtStyle(config?.artStyle);
  const armKey = config?.moodOverride === "auto" ? live.armStates.join(",") : "auto";
  const armStates = armKey === "auto" ? undefined : armKey.split(",");

  const svg = useMemo(
    () =>
      generateOttoSvg({
        seed: config?.seed ?? "otto",
        palette: config?.palette ?? "amber",
        style: artStyle,
        mood: previewMood,
        arms: armStates,
        animated: true,
        size: "100%",
        uid: "studio",
      }),
    [config?.seed, config?.palette, artStyle, previewMood, armKey],
  );

  const preview86Svg = useMemo(
    () =>
      generateOttoSvg({
        seed: config?.seed ?? "otto",
        palette: config?.palette ?? "amber",
        style: artStyle,
        mood: previewMood,
        arms: armStates,
        animated: true,
        size: 86,
        uid: "preview-86",
      }),
    [config?.seed, config?.palette, artStyle, previewMood, armKey],
  );

  const preview48Svg = useMemo(
    () =>
      generateOttoSvg({
        seed: config?.seed ?? "otto",
        palette: config?.palette ?? "amber",
        style: artStyle,
        mood: previewMood,
        arms: armStates,
        animated: true,
        size: 48,
        uid: "preview-48",
      }),
    [config?.seed, config?.palette, artStyle, previewMood, armKey],
  );

  if (!config) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
        {tr.waking}
      </div>
    );
  }

  const palette = PALETTES[config.palette];
  const pixel = artStyle === "pixel";
  const cyber = !pixel && palette.fx === "cyber";
  const digital = pixel || cyber;
  const glow = palette.glow ?? palette.ink;
  const previewBackground = cyber
    ? `linear-gradient(${glow}22 1px, transparent 1px), linear-gradient(90deg, ${glow}22 1px, transparent 1px), radial-gradient(circle at 50% 42%, #101a35 0%, #050816 68%, #020617 100%)`
    : pixel
      ? `linear-gradient(${glow}1a 1px, transparent 1px), linear-gradient(90deg, ${glow}1a 1px, transparent 1px), radial-gradient(circle at 50% 44%, #15160c 0%, ${palette.cloudShade} 72%)`
      : `radial-gradient(circle at 50% 42%, ${palette.cloud} 0%, ${palette.cloudShade} 58%, ${palette.body}33 100%)`;
  const exportBackground = transparent ? undefined : palette.cloudShade;
  const exportSvg = (animated: boolean, size: number) =>
    generateOttoSvg({
      seed: config.seed,
      palette: config.palette,
      style: artStyle,
      mood: previewMood,
      arms: armStates,
      animated,
      size,
      background: exportBackground,
      uid: "export",
    });
  const exportSheet = () =>
    generateOttoSheetSvg({
      seed: config.seed,
      palette: config.palette,
      style: artStyle,
      animated: false,
      background: exportBackground,
      uid: "export-sheet",
    });

  const commitSeed = () => {
    const next = normalizeSeed(seedDraft);
    setSeedDraft(next);
    if (next !== config.seed) void save({ seed: next });
  };

  const copySvg = async () => {
    const copiedOk = await experimental_copyToClipboard({ text: exportSvg(false, exportSize) });
    setStatus(copiedOk ? tr.svgCopied : tr.copyFailed);
  };

  const downloadSvg = async () => {
    const result = await experimental_saveFile({
      fileName: `otto-${fileSlug(config.seed)}-${previewMood}-${exportSize}.svg`,
      blob: new Blob([exportSvg(true, exportSize)], { type: "image/svg+xml;charset=utf-8" }),
    });
    setStatus(result === "started" ? tr.svgSaved : tr.downloadFailed);
  };

  const downloadPng = async () => {
    try {
      setStatus(tr.creatingPng);
      const blob = await renderPng(exportSvg(false, exportSize), exportSize, exportSize);
      const result = await experimental_saveFile({
        fileName: `otto-${fileSlug(config.seed)}-${previewMood}-${exportSize}.png`,
        blob,
      });
      setStatus(result === "started" ? `${tr.pngSaved} (${exportSize}px)` : tr.downloadFailed);
    } catch {
      setStatus(tr.pngFailed);
    }
  };

  const downloadSheetSvg = async () => {
    const result = await experimental_saveFile({
      fileName: `otto-${fileSlug(config.seed)}-sheet.svg`,
      blob: new Blob([exportSheet()], { type: "image/svg+xml;charset=utf-8" }),
    });
    setStatus(result === "started" ? tr.sheetSvgSaved : tr.downloadFailed);
  };

  const downloadSheetPng = async () => {
    try {
      setStatus(tr.creatingPng);
      const blob = await renderPng(exportSheet(), OTTO_SHEET_WIDTH * 2, OTTO_SHEET_HEIGHT * 2);
      const result = await experimental_saveFile({
        fileName: `otto-${fileSlug(config.seed)}-sheet.png`,
        blob,
      });
      setStatus(result === "started" ? tr.sheetPngSaved : tr.sheetFailed);
    } catch {
      setStatus(tr.sheetFailed);
    }
  };

  const resetPosition = () => {
    try {
      window.localStorage.removeItem(`otto-position-${pluginId}`);
    } catch {
      // Ignore storage errors.
    }
    window.dispatchEvent(new Event("otto-position-reset"));
    setStatus(tr.positionReset);
  };

  const pillClass = (active: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
      active
        ? "border-primary bg-primary text-primary-foreground"
        : "border-border bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground"
    }`;

  return (
    <div className="h-full min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-4 md:px-6">
        <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p
              className="mb-1 font-mono text-[10px] uppercase tracking-[0.22em] text-muted-foreground"
              style={pixel ? { color: palette.bodyShade } : undefined}
            >
              {pixel ? tr.eyebrowPixel : cyber ? tr.eyebrowCyber : tr.eyebrowPlain}
            </p>
            <h1
              className={
                digital
                  ? "font-mono text-2xl font-bold uppercase tracking-[0.24em] text-foreground"
                  : "text-xl font-semibold tracking-tight text-foreground"
              }
              style={pixel ? { color: palette.ink } : undefined}
            >
              Otto
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {pixel ? tr.headlinePixel : cyber ? tr.headlineCyber : tr.headlinePlain}
            </p>
          </div>
          <span
            className={`flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground ${
              digital ? "font-mono uppercase tracking-wider" : ""
            }`}
            style={
              digital
                ? {
                    borderColor: `${glow}66`,
                    boxShadow: `0 0 16px ${glow}22`,
                    color: pixel ? palette.ink : undefined,
                  }
                : undefined
            }
          >
            <span
              aria-hidden="true"
              className="size-2 rounded-full"
              style={{
                background: MOOD_TONE[previewMood],
                boxShadow: digital ? `0 0 8px ${glow}` : undefined,
              }}
            />
            {config.moodOverride === "auto" ? "Live: " : ""}
            {labels[previewMood]}
          </span>
        </header>

        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_270px_280px]">
          <section className="min-w-0 rounded-2xl border border-border bg-card p-4 md:p-6">
            <div
              className="relative overflow-hidden rounded-xl border border-border"
              style={{
                background: previewBackground,
                backgroundSize: digital ? "24px 24px, 24px 24px, 100% 100%" : undefined,
                borderColor: digital ? `${glow}${pixel ? "77" : "66"}` : undefined,
                boxShadow: digital ? `inset 0 0 40px ${glow}1f` : undefined,
              }}
            >
              <div
                className="mx-auto aspect-square w-full max-w-[360px] p-6"
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>

            <div
              className="mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background px-3 py-2.5"
              style={pixel ? { borderRadius: 4, borderColor: `${glow}66` } : undefined}
            >
              <div>
                <p className="text-xs font-medium text-foreground">{tr.previewRealSize}</p>
                <p className="text-[11px] text-muted-foreground">{tr.previewRealHint}</p>
              </div>
              <div className="ml-auto flex items-end gap-3">
                <div className="text-center">
                  <div
                    className="mx-auto grid size-[86px] place-items-center rounded-xl border border-border"
                    style={{
                      background: previewBackground,
                      borderColor: digital ? `${glow}55` : undefined,
                    }}
                    dangerouslySetInnerHTML={{ __html: preview86Svg }}
                  />
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">{tr.previewNormal}</p>
                </div>
                <div className="text-center">
                  <div
                    className="mx-auto grid size-[48px] place-items-center rounded-xl border border-border"
                    style={{
                      background: previewBackground,
                      borderColor: digital ? `${glow}55` : undefined,
                    }}
                    dangerouslySetInnerHTML={{ __html: preview48Svg }}
                  />
                  <p className="mt-1 font-mono text-[10px] text-muted-foreground">{tr.previewCompact}</p>
                </div>
              </div>
            </div>

            <div
              className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-muted-foreground"
              style={
                cyber
                  ? { background: "#050816", borderColor: `${glow}55`, color: "#a5f3fc" }
                  : pixel
                    ? {
                        background: palette.cloud,
                        borderColor: `${glow}66`,
                        color: palette.ink,
                        borderRadius: 4,
                      }
                    : undefined
              }
            >
              <span
                aria-hidden="true"
                className="mt-1.5 size-1.5 shrink-0 rounded-full"
                style={{ background: MOOD_TONE[previewMood] }}
              />
              <p className={digital ? "font-mono text-xs" : "italic"}>
                {digital
                  ? `> ${pickQuip(previewMood, config.seed, 0, normalizeLanguage(config.language))}`
                  : `“${pickQuip(previewMood, config.seed, 0, normalizeLanguage(config.language))}”`}
              </p>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">{tr.exportSizeLabel}</span>
              {EXPORT_SIZES.map((sizeOption) => (
                <button
                  key={sizeOption}
                  type="button"
                  aria-pressed={exportSize === sizeOption}
                  onClick={() => setExportSize(sizeOption)}
                  className={pillClass(exportSize === sizeOption)}
                >
                  {sizeOption}px
                </button>
              ))}
              <button
                type="button"
                role="switch"
                aria-checked={transparent}
                onClick={() => setTransparent((value) => !value)}
                className={pillClass(transparent)}
                title={tr.transparentHint}
              >
                {tr.transparentBackground}
              </button>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void copySvg()}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {tr.copySvg}
              </button>
              <button
                type="button"
                onClick={() => void downloadSvg()}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {tr.downloadSvg}
              </button>
              <button
                type="button"
                onClick={() => void downloadPng()}
                className="rounded-lg bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                {tr.downloadPng}
              </button>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-muted-foreground">{tr.sheetLabel}</span>
              <button
                type="button"
                onClick={() => void downloadSheetSvg()}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {tr.downloadSheetSvg}
              </button>
              <button
                type="button"
                onClick={() => void downloadSheetPng()}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-secondary"
              >
                {tr.downloadSheetPng}
              </button>
            </div>
            {status ? (
              <p role="status" className="mt-2 text-xs text-muted-foreground">
                {status}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="mt-2 text-xs text-destructive">
                {error}
              </p>
            ) : null}
          </section>

          <aside className="min-w-0 space-y-4">
            <div className="rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-medium text-foreground">{tr.moodTitle}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr.moodHint}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {["auto", ...Object.keys(labels)].map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={config.moodOverride === id}
                    onClick={() => void save({ moodOverride: id as MascotConfig["moodOverride"] })}
                    className={pillClass(config.moodOverride === id)}
                  >
                    {id === "auto" ? tr.auto : labels[id as Mood]}
                  </button>
                ))}
              </div>
              {config.moodOverride === "auto" ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {tr.moodNow(labels[live.mood], statusSummary(live, tr))}
                </p>
              ) : null}
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-medium text-foreground">{tr.paletteTitle}</h2>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {PALETTE_IDS.map((id: PaletteId) => {
                  const item = PALETTES[id];
                  const active = config.palette === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => void save({ palette: id })}
                      className={`flex flex-col items-start gap-1.5 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors ${
                        active
                          ? "border-primary bg-secondary text-foreground"
                          : "border-border text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                      }`}
                      style={
                        active && (item.fx === "cyber" || item.fx === "pixel")
                          ? { borderColor: item.glow ?? item.ink, boxShadow: `0 0 14px ${item.glow ?? item.ink}33` }
                          : undefined
                      }
                    >
                      <span className="flex shrink-0 gap-1">
                        {[item.ink, item.cloud, item.body, item.accent].map((color) => (
                          <span
                            key={color}
                            className="size-3 rounded-full border border-black/10"
                            style={{ background: color }}
                          />
                        ))}
                      </span>
                      <span className="w-full truncate text-[11px] font-medium">{paletteNames[id]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-medium text-foreground">{tr.styleTitle}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr.styleHint}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {ART_STYLE_IDS.map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={config.artStyle === id}
                    onClick={() => void save({ artStyle: id })}
                    className={pillClass(config.artStyle === id)}
                  >
                    {id === "pixel" ? tr.stylePixel : tr.styleVector}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-medium text-foreground">{tr.shapeTitle}</h2>
              <p className="mt-1 text-xs text-muted-foreground">{tr.shapeHint}</p>
              <div className="mt-3 flex items-center gap-2">
                <input
                  value={seedDraft}
                  onChange={(event) => setSeedDraft(event.target.value)}
                  onBlur={commitSeed}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitSeed();
                    }
                  }}
                  maxLength={64}
                  aria-label={tr.seedLabel}
                  className="min-w-0 flex-1 rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs text-foreground outline-none focus:border-primary"
                />
                <button
                  type="button"
                  onClick={commitSeed}
                  className="shrink-0 rounded-lg border border-border px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  {tr.generate}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = randomSeed();
                    setSeedDraft(next);
                    void save({ seed: next });
                  }}
                  className="shrink-0 rounded-lg border border-border px-2.5 py-2 text-xs font-medium text-foreground hover:bg-secondary"
                >
                  {tr.dice}
                </button>
              </div>
            </div>

          </aside>

          <aside className="min-w-0 space-y-4 md:col-span-2 xl:col-span-1">
            <div className="space-y-2 rounded-2xl border border-border bg-card p-4">
              <h2 className="text-sm font-medium text-foreground">{tr.behaviorTitle}</h2>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                <Toggle
                  checked={config.enabled}
                  onChange={(next) => void save({ enabled: next })}
                  label={tr.showCompanion}
                  hint={tr.showCompanionHint}
                />
                <Toggle
                  checked={config.quips}
                  onChange={(next) => void save({ quips: next })}
                  label={tr.autoQuips}
                  hint={tr.autoQuipsHint}
                />
                <Toggle
                  checked={config.showOnMobile}
                  onChange={(next) => void save({ showOnMobile: next })}
                  label={tr.showOnMobile}
                  hint={tr.showOnMobileHint}
                />
                <Toggle
                  checked={config.compact}
                  onChange={(next) => void save({ compact: next })}
                  label={tr.compactMode}
                  hint={tr.compactModeHint}
                />
                <Toggle
                  checked={config.lockPosition}
                  onChange={(next) => void save({ lockPosition: next })}
                  label={tr.lockPosition}
                  hint={tr.lockPositionHint}
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1">
                <div className="rounded-xl border border-border bg-background px-3 py-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{tr.silenceTitle}</p>
                      <p className="text-xs text-muted-foreground">
                        {silenced ? tr.silencePaused : tr.silenceHint}
                      </p>
                    </div>
                    <button
                      type="button"
                      aria-pressed={silenced}
                      onClick={() => void silence(silenced ? 0 : 60)}
                      className={pillClass(silenced)}
                    >
                      {silenced ? tr.resumeQuips : tr.silence1h}
                    </button>
                  </div>
                </div>
                <div className="rounded-xl border border-border bg-background px-3 py-2.5">
                  <p className="text-sm font-medium text-foreground">{tr.languageLabel}</p>
                  <p className="text-xs text-muted-foreground">{tr.languageHint}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(["it", "en"] as const).map((id) => (
                      <button
                        key={id}
                        type="button"
                        aria-pressed={config.language === id}
                        onClick={() => void save({ language: id })}
                        className={pillClass(config.language === id)}
                      >
                        {id === "it" ? "Italiano" : "English"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={resetPosition}
                title={tr.resetPositionHint}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-left text-sm font-medium text-foreground hover:bg-secondary/60"
              >
                {tr.resetPosition}
                <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                  {tr.resetPositionHint}
                </span>
              </button>
            </div>

            <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
              {tr.fromTerminal} <code className="font-mono">room-cli mascot show</code>,{" "}
              <code className="font-mono">export --out otto.svg</code>,{" "}
              <code className="font-mono">say "Fatto."</code>.
            </p>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.navPanel({
    id: "otto",
    title: "Otto",
    icon: "Bot",
    path: "otto",
    component: StudioPage,
  });
  app.slots.experimental_appOverlay({
    id: "otto-companion",
    component: OttoOverlay,
  });
});
