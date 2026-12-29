// Live thread -> Otto mood/arm mapping. Pure helpers shared by the overlay, studio and tests.
import type { Mood } from "./otto.ts";

export type ArmState = Mood;

export interface ThreadLike {
  id: string;
  status?: string;
  hasPendingInteraction?: boolean;
  indicator?: string;
  isHidden?: boolean;
  displayTitle?: string;
}

/** A single thread's mood, using the same precedence as the overlay summary. */
export function threadMood(thread: ThreadLike): Mood {
  if (thread.hasPendingInteraction) return "waiting";
  if (thread.status === "error" || thread.indicator === "unread-error") return "error";
  if (
    thread.status === "active" ||
    thread.status === "starting" ||
    thread.status === "stopping" ||
    thread.status === "pending"
  ) {
    return "working";
  }
  if (thread.indicator === "unread-success") return "happy";
  return "idle";
}

export interface ArmAssignment {
  states: ArmState[];
  slots: Record<string, number>;
}

/**
 * Map live threads onto Otto's eight arms. Existing active threads keep their
 * arm across renders via `previous`; newly active threads take the lowest free
 * arm, and inactive threads release theirs. When no previous map is passed the
 * assignment is deterministic (sorted by thread id).
 */
export function assignArmStates(
  threads: readonly ThreadLike[],
  previous: Readonly<Record<string, number>> = {},
  limit = 8,
): ArmAssignment {
  const armCount = Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : 0;
  const active = threads
    .filter((thread) => !thread.isHidden)
    .map((thread) => ({ id: thread.id, state: threadMood(thread) }))
    .filter((entry) => entry.state !== "idle")
    .sort((a, b) => a.id.localeCompare(b.id));

  const activeIds = new Set(active.map((entry) => entry.id));
  const slots: Record<string, number> = {};
  const used = new Set<number>();

  for (const entry of active) {
    const previousSlot = previous[entry.id];
    if (
      typeof previousSlot === "number" &&
      Number.isInteger(previousSlot) &&
      previousSlot >= 0 &&
      previousSlot < armCount &&
      !used.has(previousSlot)
    ) {
      slots[entry.id] = previousSlot;
      used.add(previousSlot);
    }
  }

  for (const entry of active) {
    if (slots[entry.id] !== undefined) continue;
    for (let slot = 0; slot < armCount; slot += 1) {
      if (used.has(slot)) continue;
      slots[entry.id] = slot;
      used.add(slot);
      break;
    }
  }

  // Drop stale entries for threads that are no longer active.
  for (const id of Object.keys(slots)) {
    if (!activeIds.has(id)) delete slots[id];
  }

  const states: ArmState[] = Array.from({ length: armCount }, () => "idle");
  for (const entry of active) {
    const slot = slots[entry.id];
    if (slot !== undefined) states[slot] = entry.state;
  }
  return { states, slots };
}

/** Stateless deterministic arm states (useful for exports and tests). */
export function buildArmStates(threads: readonly ThreadLike[], limit = 8): ArmState[] {
  return assignArmStates(threads, {}, limit).states;
}

/** Normalize an armStates option; undefined/empty means "derive from mood". */
export function normalizeArmStates(value: unknown, fallback: Mood = "idle"): ArmState[] | undefined {
  if (!Array.isArray(value) || value.length === 0) return undefined;
  return value
    .slice(0, 8)
    .map((entry) =>
      typeof entry === "string" &&
      ["idle", "working", "waiting", "happy", "error"].includes(entry)
        ? (entry as Mood)
        : fallback,
    );
}
