import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getSegmentCutReason,
  joinOrderedTranscript,
  segmentErrorMessage,
  transcribeSegmentWithRetry,
} from "./chunking";

describe("chunked voice recording policy", () => {
  afterEach(() => vi.useRealTimers());

  it("cuts at the first qualifying silence after 18 seconds", () => {
    expect(getSegmentCutReason(17_999, 0.01, 1_000)).toBeNull();
    expect(getSegmentCutReason(18_000, 0.01, 449)).toBeNull();
    expect(getSegmentCutReason(18_100, 0.01, 450)).toBe("silence");
  });

  it("hard cuts at 26 seconds and never silences inside the first three seconds", () => {
    expect(getSegmentCutReason(2_999, 0, 900)).toBeNull();
    expect(getSegmentCutReason(25_999, 0.2, 0)).toBeNull();
    expect(getSegmentCutReason(26_000, 0.2, 0)).toBe("hard-limit");
  });

  it("reassembles out-of-order results by sequence number", () => {
    expect(joinOrderedTranscript([
      { seq: 2, text: "third" },
      { seq: 0, text: "first" },
      { seq: 1, text: "second" },
    ])).toBe("first second third");
  });

  it("retries transient errors with exponential backoff then succeeds", async () => {
    vi.useFakeTimers();
    const upload = vi.fn()
      .mockRejectedValueOnce({ status: 502 })
      .mockRejectedValueOnce(new TypeError("network"))
      .mockResolvedValue("transcribed");
    const resultPromise = transcribeSegmentWithRetry(upload);

    await vi.runAllTimersAsync();
    await expect(resultPromise).resolves.toEqual({ ok: true, value: "transcribed" });
    expect(upload).toHaveBeenCalledTimes(3);
  });

  it("returns a persistent failed result and a friendly session-cap message", async () => {
    const result = await transcribeSegmentWithRetry(
      async () => { throw { code: "session_limit_reached" }; },
      async () => undefined
    );
    expect(result.ok).toBe(false);
    expect(segmentErrorMessage((result as { ok: false; error: unknown }).error)).toContain("recording time limit");
  });
});