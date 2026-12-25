import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LongVoiceRecorder } from "./LongVoiceRecorder";

const mocked = vi.hoisted(() => ({ useChunkedRecorder: vi.fn() }));

vi.mock("./useChunkedRecorder", () => ({
  useChunkedRecorder: mocked.useChunkedRecorder,
}));

describe("LongVoiceRecorder", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("shows each transcription part and enables editing only after successful processing", () => {
    mocked.useChunkedRecorder.mockReturnValue({
      status: "done",
      elapsedSeconds: 26,
      loudness: 0,
      pendingParts: 0,
      message: null,
      transcript: "I have a headache",
      segments: [{
        seq: 0,
        durationSeconds: 26,
        blob: new Blob(["audio"]),
        text: "I have a headache",
        status: "done",
      }],
      startRecording: vi.fn(),
      pauseRecording: vi.fn(),
      resumeRecording: vi.fn(),
      finishRecording: vi.fn(),
      retrySegment: vi.fn(),
    });
    const onTranscriptChange = vi.fn();
    const onTypeInstead = vi.fn();

    render(
      <LongVoiceRecorder
        mode="patient"
        language="en-IN"
        onTranscriptChange={onTranscriptChange}
        onTypeInstead={onTypeInstead}
      />
    );

    expect(screen.getByText("Part 1")).toBeInTheDocument();
    expect(screen.getByText("I have a headache")).toBeInTheDocument();
    expect(screen.getByLabelText("Your words (editable after transcription)")).not.toHaveAttribute("readonly");
    expect(screen.getByText("Take your time. Keep talking. You can pause.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /type instead/i }));
    expect(onTypeInstead).toHaveBeenCalledOnce();
  });

  it("keeps the transcript read-only while a part has failed", () => {
    const retrySegment = vi.fn();
    mocked.useChunkedRecorder.mockReturnValue({
      status: "done",
      elapsedSeconds: 28,
      loudness: 0,
      pendingParts: 0,
      message: null,
      transcript: "",
      segments: [{
        seq: 2,
        durationSeconds: 26,
        blob: new Blob(["audio"]),
        text: "",
        status: "failed",
        error: "Could not transcribe this part, tap to retry",
      }],
      startRecording: vi.fn(),
      pauseRecording: vi.fn(),
      resumeRecording: vi.fn(),
      finishRecording: vi.fn(),
      retrySegment,
    });

    render(<LongVoiceRecorder mode="patient" language="en-IN" />);

    expect(screen.getByText("Could not transcribe this part, tap to retry.")).toBeInTheDocument();
    expect(screen.getByLabelText("Your words (editable after transcription)")).toHaveProperty("readOnly", true);
    fireEvent.click(screen.getByRole("button", { name: "Retry part 3" }));
    expect(retrySegment).toHaveBeenCalledWith(2);
  });
});