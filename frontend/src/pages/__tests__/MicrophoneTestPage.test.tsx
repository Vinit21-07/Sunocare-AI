import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { MicrophoneTestPage } from "../MicrophoneTestPage";

const mockPatient: api.AuthUser = {
  id: "11111111-1111-1111-1111-111111111111",
  full_name: "Aarav Kulkarni",
  email: "aarav@example.com",
  role: "patient",
};

function renderMicPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/patient/microphone-test"]}>
          <MicrophoneTestPage />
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

describe("MicrophoneTestPage & useAudioRecorder", () => {
  it("shows Chrome/Edge guidance when microphone permission is denied", async () => {
    const err = new DOMException("Denied", "NotAllowedError");
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(err) },
      configurable: true,
    });

    renderMicPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));

    const deniedMsgs = await screen.findAllByText(/microphone permission was denied/i);
    expect(deniedMsgs.length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/chrome or edge on windows/i).length).toBeGreaterThanOrEqual(1);
  });

  it("shows clear messages for no-device and unsupported-browser states", async () => {
    const notFoundErr = new DOMException("No mic", "NotFoundError");
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockRejectedValue(notFoundErr) },
      configurable: true,
    });

    renderMicPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    expect((await screen.findAllByText(/no microphone was found/i)).length).toBeGreaterThanOrEqual(1);

    cleanup();
    vi.stubGlobal("MediaRecorder", undefined);
    renderMicPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    expect(
      (await screen.findAllByText(/your browser does not support audio recording/i)).length
    ).toBeGreaterThanOrEqual(1);
  });

  it("stops all MediaStream tracks when recording stops and on unmount", async () => {
    const stopTrack = vi.fn();
    const mockStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
      configurable: true,
    });

    const { unmount } = renderMicPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));

    const stopBtn = await screen.findByRole("button", { name: /stop recording/i });
    fireEvent.click(stopBtn);

    expect(stopTrack).toHaveBeenCalled();

    // Start again and unmount while recording
    fireEvent.click(screen.getByRole("button", { name: /record again/i }));
    await screen.findByRole("button", { name: /stop recording/i });
    unmount();
    expect(stopTrack.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("auto-stops recording at the 120-second maximum duration", async () => {
    vi.useFakeTimers();
    const stopTrack = vi.fn();
    const mockStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
      configurable: true,
    });

    renderMicPage();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    });

    expect(screen.getByRole("button", { name: /stop recording/i })).toBeInTheDocument();

    await act(async () => {
      vi.advanceTimersByTime(121_000);
    });

    expect(screen.getByText(/maximum duration reached/i)).toBeInTheDocument();
    expect(stopTrack).toHaveBeenCalled();
  });

  it("keeps recording on upload error for retry and shows warning when too_quiet is true", async () => {
    const stopTrack = vi.fn();
    const mockStream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    Object.defineProperty(navigator, "mediaDevices", {
      value: { getUserMedia: vi.fn().mockResolvedValue(mockStream) },
      configurable: true,
    });

    const checkSpy = vi
      .spyOn(api, "checkAudio")
      .mockRejectedValueOnce(new api.ApiError(422, "Audio upload failed"))
      .mockResolvedValueOnce({
        duration_seconds: 2.1,
        original_format: "webm",
        original_size_bytes: 2048,
        normalized: { format: "wav", sample_rate: 16000, channels: 1, size_bytes: 67200 },
        too_quiet: true,
        mean_volume_db: -65.4,
        max_volume_db: -58.0,
      });

    renderMicPage();
    fireEvent.click(screen.getByRole("button", { name: /start recording/i }));
    fireEvent.click(await screen.findByRole("button", { name: /stop recording/i }));

    const analyseBtn = await screen.findByRole("button", { name: /analyse recording/i });
    fireEvent.click(analyseBtn);

    expect(await screen.findByText("Audio upload failed")).toBeInTheDocument();
    // Recording is still kept so the user can retry
    expect(screen.getByRole("button", { name: /analyse recording/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /analyse recording/i }));
    await waitFor(() => expect(checkSpy).toHaveBeenCalledTimes(2));

    expect(await screen.findByText(/recording is too quiet/i)).toBeInTheDocument();
  });
});
