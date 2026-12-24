import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { transcribeAudio } from "../../lib/api";
import { useChunkedRecorder } from "./useChunkedRecorder";

vi.mock("../../lib/api", () => ({ transcribeAudio: vi.fn() }));

const stopCallbacks: Array<() => void> = [];

class ControlledMediaRecorder {
  static instances: ControlledMediaRecorder[] = [];
  static isTypeSupported = (_mimeType: string) => true;

  state: RecordingState = "inactive";
  mimeType = "audio/webm";
  ondataavailable: ((event: BlobEvent) => void) | null = null;
  onstop: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  constructor(_stream: MediaStream) {
    ControlledMediaRecorder.instances.push(this);
  }

  start() {
    this.state = "recording";
  }

  stop() {
    this.state = "inactive";
    stopCallbacks.push(() => {
      const index = ControlledMediaRecorder.instances.indexOf(this);
      this.ondataavailable?.({ data: new Blob([`segment-${index}`], { type: "audio/webm" }) } as BlobEvent);
      this.onstop?.(new Event("stop"));
    });
  }

  pause() {
    this.state = "paused";
  }

  resume() {
    this.state = "recording";
  }
}

class FakeAudioContext {
  createMediaStreamSource = () => ({ connect: vi.fn() });
  createAnalyser = () => ({
    fftSize: 1024,
    getByteTimeDomainData: (samples: Uint8Array) => samples.fill(128),
  });
  close = vi.fn().mockResolvedValue(undefined);
}

describe("useChunkedRecorder", () => {
  let mediaDevicesDescriptor: PropertyDescriptor | undefined;

  beforeEach(() => {
    stopCallbacks.length = 0;
    ControlledMediaRecorder.instances = [];
    mediaDevicesDescriptor = Object.getOwnPropertyDescriptor(navigator, "mediaDevices");
    const track = {
      enabled: true,
      stop: vi.fn(),
      addEventListener: vi.fn(),
    } as unknown as MediaStreamTrack;
    const stream = {
      getTracks: () => [track],
      getAudioTracks: () => [track],
    } as unknown as MediaStream;
    Object.defineProperty(navigator, "mediaDevices", {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue(stream) },
    });
    vi.stubGlobal("MediaRecorder", ControlledMediaRecorder);
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal("requestAnimationFrame", vi.fn(() => 1));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.mocked(transcribeAudio).mockImplementation(async (_blob, _filename, options) => ({
      transcript: `part-${options?.seq ?? "unknown"}`,
      empty: false,
    } as Awaited<ReturnType<typeof transcribeAudio>>));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (mediaDevicesDescriptor) {
      Object.defineProperty(navigator, "mediaDevices", mediaDevicesDescriptor);
    } else {
      Reflect.deleteProperty(navigator, "mediaDevices");
    }
    vi.clearAllMocks();
  });

  it("keeps independently recorded parts ordered when resuming before the old stop event", async () => {
    const { result } = renderHook(() => useChunkedRecorder({ language: "en-IN" }));

    await act(async () => result.current.startRecording());
    expect(ControlledMediaRecorder.instances).toHaveLength(1);

    await act(async () => result.current.pauseRecording());
    await act(async () => result.current.resumeRecording());
    expect(ControlledMediaRecorder.instances).toHaveLength(2);

    await act(async () => {
      stopCallbacks.shift()?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.segments[0]?.status).toBe("done"));

    await act(async () => result.current.finishRecording());
    await act(async () => {
      stopCallbacks.shift()?.();
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.status).toBe("done"));
    expect(result.current.segments.map((segment) => segment.seq)).toEqual([0, 1]);
    expect(result.current.transcript).toBe("part-0 part-1");
    expect(transcribeAudio).toHaveBeenCalledTimes(2);
  });

  it("warns before leaving while a segment upload is still processing", async () => {
    let finishUpload: (() => void) | undefined;
    vi.mocked(transcribeAudio).mockImplementation(() => new Promise((resolve) => {
      finishUpload = () => resolve({
        transcript: "done",
        empty: false,
        language_code: "en-IN",
        provider: "fake",
        model: "fake",
        request_id: null,
        duration_seconds: 1,
        ai_generated: true,
      });
    }));
    const { result } = renderHook(() => useChunkedRecorder({ language: "en-IN" }));

    await act(async () => result.current.startRecording());
    await act(async () => result.current.finishRecording());
    await act(async () => {
      stopCallbacks.shift()?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.pendingParts).toBe(1));

    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);

    await act(async () => {
      finishUpload?.();
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.status).toBe("done"));
  });
});