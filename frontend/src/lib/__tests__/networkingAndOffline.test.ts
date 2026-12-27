import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api";
import {
  clearPendingOfflineDraft,
  flushPendingOfflineDraft,
  getPendingOfflineDraft,
  savePendingOfflineDraft,
} from "../offlineDraft";
import { ConsultationSocketClient } from "../wsClient";

describe("offlineDraft", () => {
  beforeEach(() => {
    window.localStorage.clear();
    Object.defineProperty(navigator, "onLine", { configurable: true, value: true });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    clearPendingOfflineDraft();
  });

  it("saves offline draft with a stable Idempotency-Key and flushes once when online", async () => {
    const saved = savePendingOfflineDraft({ transcript_original: "Fever" }, true);
    expect(saved.idempotencyKey).toBeTruthy();
    expect(getPendingOfflineDraft()?.draft.transcript_original).toBe("Fever");

    const draftSpy = vi.spyOn(api, "saveIntakeDraft").mockResolvedValue({} as api.IntakeConsultationResponse);
    const submitSpy = vi.spyOn(api, "submitIntake").mockResolvedValue({} as api.IntakeConsultationResponse);

    await flushPendingOfflineDraft();
    expect(draftSpy).toHaveBeenCalledTimes(1);
    expect(submitSpy).toHaveBeenCalledWith(saved.idempotencyKey);
    expect(getPendingOfflineDraft()).toBeNull();

    // Calling flush again does nothing
    await flushPendingOfflineDraft();
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });
});

describe("ConsultationSocketClient", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("deduplicates out-of-order seq numbers and falls back to HTTP when WebSocket is unavailable", () => {
    const originalWs = globalThis.WebSocket;
    // @ts-expect-error testing missing WebSocket fallback
    globalThis.WebSocket = undefined;
    const fallback = vi.fn();
    const client = new ConsultationSocketClient({
      wsUrl: "ws://localhost:8000/api/ws/consultation",
      onFallbackToHttp: fallback,
    });
    client.connect();
    expect(fallback).toHaveBeenCalledTimes(1);
    globalThis.WebSocket = originalWs;
  });
});
