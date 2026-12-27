import { afterEach, describe, expect, it, vi } from "vitest";
import { readAloudWithFallback } from "../readAloud";

describe("readAloudWithFallback", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("falls back to clear text when provider TTS is unavailable and no matching device voice exists", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [{ lang: "fr-FR", name: "French" }],
        cancel: vi.fn(),
        speak: vi.fn(),
      },
    });

    const result = await readAloudWithFallback("मला ताप आहे", "mr-IN");
    expect(result.source).toBe("text_only");
    expect(result.language).toBe("mr-IN");
  });

  it("uses verified matching device voice when provider TTS fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 503 }));
    const speak = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        getVoices: () => [{ lang: "hi-IN", name: "Hindi India" }],
        cancel: vi.fn(),
        speak,
      },
    });

    const result = await readAloudWithFallback("मुझे बुखार है", "hi-IN");
    expect(result.source).toBe("device");
    expect(speak).toHaveBeenCalledTimes(1);
  });
});
