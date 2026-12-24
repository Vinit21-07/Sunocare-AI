import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { VoiceCheckPage } from "../VoiceCheckPage";

const mockPatient: api.AuthUser = {
  id: "11111111-1111-1111-1111-111111111111",
  full_name: "Aarav Kulkarni",
  email: "aarav@example.com",
  role: "patient",
};

function renderVoiceCheckPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/patient/voice-check"]}>
          <VoiceCheckPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

class MockMediaRecorder {
  static isTypeSupported = vi.fn(() => true);
  state: "inactive" | "recording" = "inactive";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;

  start() {
    this.state = "recording";
  }

  stop() {
    if (this.state === "inactive") return;
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob(["audio-bytes"], { type: this.mimeType }) } as BlobEvent);
    this.onstop?.();
  }
}

beforeEach(() => {
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(mockPatient);
  vi.spyOn(api, "fetchAudioLimits").mockResolvedValue({ max_seconds: 28, max_bytes: 10485760 });
  vi.spyOn(api, "fetchAiStatus").mockResolvedValue({
    stt: { available: true, provider: "sarvam", model: "saaras:v4" },
    translation_configured: true,
    tts_configured: false,
    tts: { available: false, provider: null, model: null, languages: [] },
  });
  Object.defineProperty(window, "isSecureContext", { value: true, configurable: true });
  vi.stubGlobal("MediaRecorder", MockMediaRecorder);
  if (!URL.createObjectURL) {
    URL.createObjectURL = vi.fn(() => "blob:mock-url");
  } else {
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-url");
  }
  if (!URL.revokeObjectURL) {
    URL.revokeObjectURL = vi.fn();
  } else {
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  }
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  cleanup();
});

async function recordShortClip() {
  const stopTrack = vi.fn();
  const mockStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
  Object.defineProperty(navigator, "mediaDevices", {
    value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
    configurable: true,
  });
  fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
  fireEvent.click(await screen.findByRole("button", { name: /stop recording/i }));
  return stopTrack;
}

describe("VoiceCheckPage & STT", () => {
  it("reads maximum duration from /api/audio/limits and auto-stops at that limit", async () => {
    vi.spyOn(api, "fetchAudioLimits").mockResolvedValue({ max_seconds: 15, max_bytes: 10485760 });
    renderVoiceCheckPage();

    expect(
      await screen.findByText(/Record up to 15 seconds\. You can record several short messages\./i)
    ).toBeInTheDocument();

    vi.useFakeTimers();
    const stopTrack = vi.fn();
    const mockStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
      configurable: true,
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    });
    await act(async () => {
      vi.advanceTimersByTime(16_000);
    });

    expect(screen.getByText(/maximum duration reached/i)).toBeInTheDocument();
    expect(stopTrack).toHaveBeenCalled();
  });

  it("shows Chrome/Edge guidance on permission denied, plus no-device and unsupported states", async () => {
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(new DOMException("Denied", "NotAllowedError")) },
      configurable: true,
    });

    renderVoiceCheckPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    expect((await screen.findAllByText(/microphone permission was denied/i)).length).toBeGreaterThanOrEqual(1);

    cleanup();
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(new DOMException("No mic", "NotFoundError")) },
      configurable: true,
    });
    renderVoiceCheckPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    expect((await screen.findAllByText(/no microphone was found/i)).length).toBeGreaterThanOrEqual(1);

    cleanup();
    vi.stubGlobal("MediaRecorder", undefined);
    renderVoiceCheckPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    expect(
      (await screen.findAllByText(/your browser does not support audio recording/i)).length
    ).toBeGreaterThanOrEqual(1);
  });

  it("renders transcript with AI-generated badge and handles empty transcript", async () => {
    vi.spyOn(api, "transcribeAudio")
      .mockResolvedValueOnce({
        transcript: "मला दोन दिवसांपासून ताप आहे",
        empty: false,
        language_code: "mr-IN",
        provider: "sarvam",
        model: "saaras:v4",
        request_id: "req_1",
        duration_seconds: 1.5,
        ai_generated: true,
      })
      .mockResolvedValueOnce({
        transcript: "",
        empty: true,
        language_code: "mr-IN",
        provider: "sarvam",
        model: "saaras:v4",
        request_id: "req_2",
        duration_seconds: 1.0,
        ai_generated: true,
      });

    renderVoiceCheckPage();
    await recordShortClip();

    fireEvent.click(await screen.findByRole("button", { name: /^transcribe$/i }));
    expect(await screen.findByText("मला दोन दिवसांपासून ताप आहे")).toBeInTheDocument();
    expect(screen.getByText("AI-generated")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^transcribe$/i }));
    expect(await screen.findByText(/no speech detected/i)).toBeInTheDocument();
  });

  it("shows not-configured notice and disables Transcribe when stt.available is false", async () => {
    vi.spyOn(api, "fetchAiStatus").mockResolvedValue({
      stt: { available: false, provider: null, model: null },
      translation_configured: false,
      tts_configured: false,
      tts: { available: false, provider: null, model: null, languages: [] },
    });

    renderVoiceCheckPage();
    expect(
      await screen.findByText(/speech recognition is not configured on this server/i)
    ).toBeInTheDocument();

    await recordShortClip();
    const transcribeBtn = await screen.findByRole("button", { name: /^transcribe$/i });
    expect(transcribeBtn).toBeDisabled();
  });

  it("shows specific messages for each error code and keeps the recording for retry", async () => {
    vi.spyOn(api, "transcribeAudio")
      .mockRejectedValueOnce(new api.ApiError(503, "Not configured", [], "ai_not_configured"))
      .mockRejectedValueOnce(new api.ApiError(429, "Rate limited", [], "ai_rate_limited"))
      .mockRejectedValueOnce(new api.ApiError(504, "Timeout", [], "ai_timeout"))
      .mockRejectedValueOnce(
        new api.ApiError(409, "Choose language", [], "missing_preferred_language")
      );

    renderVoiceCheckPage();
    await recordShortClip();

    const transcribeBtn = await screen.findByRole("button", { name: /^transcribe$/i });

    fireEvent.click(transcribeBtn);
    expect(
      await screen.findByText(/speech recognition is not configured on this server/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^transcribe$/i })).toBeInTheDocument();

    fireEvent.click(transcribeBtn);
    expect(await screen.findByText(/too many requests right now/i)).toBeInTheDocument();

    fireEvent.click(transcribeBtn);
    expect(await screen.findByText(/speech recognition timed out/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^retry$/i })).toBeInTheDocument();

    fireEvent.click(transcribeBtn);
    expect(
      await screen.findByText(/choose your preferred language in your profile first/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /go to profile/i })).toBeInTheDocument();
  });
});
