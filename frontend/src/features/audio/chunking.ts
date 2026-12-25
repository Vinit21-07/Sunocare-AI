import { getPatientStrings } from "../../content/patientLanguage";

export const SEGMENT_SILENCE_RMS_THRESHOLD = 0.035;
export const SEGMENT_SILENCE_CUT_MS = 450;
export const SEGMENT_SILENCE_CUT_AFTER_MS = 18_000;
export const SEGMENT_HARD_CUT_MS = 26_000;

export type SegmentCutReason = "silence" | "hard-limit";

export function getSegmentCutReason(
  elapsedMs: number,
  rms: number,
  silentMs: number
): SegmentCutReason | null {
  if (elapsedMs >= SEGMENT_HARD_CUT_MS) return "hard-limit";
  if (
    elapsedMs >= SEGMENT_SILENCE_CUT_AFTER_MS &&
    elapsedMs >= 3_000 &&
    rms < SEGMENT_SILENCE_RMS_THRESHOLD &&
    silentMs >= SEGMENT_SILENCE_CUT_MS
  ) {
    return "silence";
  }
  return null;
}

export function joinOrderedTranscript<T extends { seq: number; text: string }>(
  segments: readonly T[]
): string {
  return [...segments]
    .filter((segment) => segment.text.trim())
    .sort((left, right) => left.seq - right.seq)
    .map((segment) => segment.text.trim())
    .join(" ");
}

export function segmentErrorMessage(error: unknown, language = "en-IN"): string {
  const apiError = error as { code?: string; message?: string } | null;
  const text = getPatientStrings(language).audio;
  if (apiError?.code === "session_limit_reached") {
    return text.sessionLimit;
  }
  if (apiError?.code === "ai_not_configured") {
    return text.voiceNotConfigured;
  }
  return text.failedPart;
}

function shouldRetry(error: unknown): boolean {
  const status = (error as { status?: number } | null)?.status;
  return status === undefined || [429, 502, 504].includes(status);
}

export async function transcribeSegmentWithRetry<T>(
  upload: () => Promise<T>,
  wait: (milliseconds: number) => Promise<void> = (milliseconds) =>
    new Promise((resolve) => window.setTimeout(resolve, milliseconds)),
  maxAttempts = 3
): Promise<{ ok: true; value: T } | { ok: false; error: unknown }> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return { ok: true, value: await upload() };
    } catch (error) {
      lastError = error;
      if (attempt === maxAttempts - 1 || !shouldRetry(error)) break;
      await wait(500 * 2 ** attempt);
    }
  }
  return { ok: false, error: lastError };
}