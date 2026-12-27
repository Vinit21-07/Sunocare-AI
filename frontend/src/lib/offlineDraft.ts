import { saveIntakeDraft, submitIntake, type IntakeDraftPayload, type IntakeConsultationResponse } from "./api";

const OFFLINE_DRAFT_KEY = "sunocare_offline_draft_v1";

export interface OfflinePendingSubmission {
  idempotencyKey: string;
  draft: IntakeDraftPayload;
  submitRequested: boolean;
  savedAt: string;
}

let flushInFlight = false;

export function createIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function getPendingOfflineDraft(): OfflinePendingSubmission | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(OFFLINE_DRAFT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflinePendingSubmission;
  } catch {
    return null;
  }
}

export function savePendingOfflineDraft(
  draft: IntakeDraftPayload,
  submitRequested = true
): OfflinePendingSubmission {
  const existing = getPendingOfflineDraft();
  const entry: OfflinePendingSubmission = {
    idempotencyKey: existing?.idempotencyKey ?? createIdempotencyKey(),
    draft,
    submitRequested,
    savedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(OFFLINE_DRAFT_KEY, JSON.stringify(entry));
  }
  return entry;
}

export function clearPendingOfflineDraft(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(OFFLINE_DRAFT_KEY);
  }
}

/**
 * Flush the stored offline draft/submission exactly once when connectivity returns.
 * Uses the stored Idempotency-Key so retries never duplicate submission.
 */
export async function flushPendingOfflineDraft(): Promise<IntakeConsultationResponse | null> {
  if (flushInFlight) return null;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return null;

  const pending = getPendingOfflineDraft();
  if (!pending) return null;

  flushInFlight = true;
  try {
    const saved = await saveIntakeDraft(pending.draft);
    const result = pending.submitRequested
      ? await submitIntake(pending.idempotencyKey)
      : saved;
    clearPendingOfflineDraft();
    return result;
  } finally {
    flushInFlight = false;
  }
}
