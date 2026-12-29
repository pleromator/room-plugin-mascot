// Cloud Credits helpers shared by the credit watcher and tests.
export interface CreditsSnapshot {
  credits?: number | null;
  credits_limit?: number;
  extra_credits?: number;
}

/** Remaining Cloud Credits: unused plan allowance plus extra credits. */
export function creditsRemaining(usage: CreditsSnapshot): number | null {
  const used = typeof usage.credits === "number" && Number.isFinite(usage.credits) ? usage.credits : null;
  const limit =
    typeof usage.credits_limit === "number" && Number.isFinite(usage.credits_limit)
      ? usage.credits_limit
      : null;
  if (used === null || limit === null || limit <= 0) return null;
  const extra =
    typeof usage.extra_credits === "number" && Number.isFinite(usage.extra_credits)
      ? Math.max(0, usage.extra_credits)
      : 0;
  return Math.max(0, limit - used) + extra;
}

/** True when remaining credits are at or below the threshold of the plan limit. */
export function isLowCredits(usage: CreditsSnapshot, threshold = 0.15): boolean {
  const limit = usage.credits_limit;
  if (typeof limit !== "number" || !Number.isFinite(limit) || limit <= 0) return false;
  const remaining = creditsRemaining(usage);
  if (remaining === null) return false;
  return remaining / limit <= threshold;
}
