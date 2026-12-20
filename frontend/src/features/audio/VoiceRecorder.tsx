import { Mic, RotateCcw, Square, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, CardBody } from "../../components/ui";
import { type UseAudioRecorderResult } from "./useAudioRecorder";

export interface VoiceRecorderProps {
  recorder: UseAudioRecorderResult;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceRecorder({ recorder }: VoiceRecorderProps) {
  const {
    status,
    elapsedSeconds,
    maxSeconds,
    inputLevel,
    audioUrl,
    errorMessage,
    autoStopped,
    startRecording,
    stopRecording,
    discardRecording,
  } = recorder;

  const statusAnnouncement =
    status === "requesting-permission"
      ? "Requesting microphone permission."
      : status === "recording"
        ? `Recording in progress. ${elapsedSeconds} of ${maxSeconds} seconds.`
        : status === "recorded"
          ? autoStopped
            ? `Recording stopped automatically at the ${maxSeconds}-second maximum.`
            : "Recording ready for playback."
          : status === "uploading"
            ? "Uploading recording for analysis."
            : status === "error"
              ? errorMessage ?? "Microphone error."
              : "Microphone ready.";

  return (
    <Card>
      <CardBody className="space-y-5">
        <div className="sr-only" aria-live="polite" aria-atomic="true">
          {statusAnnouncement}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Badge
              variant={
                status === "recording"
                  ? "danger"
                  : status === "recorded"
                    ? "success"
                    : status === "error"
                      ? "warning"
                      : "neutral"
              }
            >
              {status === "recording"
                ? "Recording"
                : status === "requesting-permission"
                  ? "Requesting permission..."
                  : status === "recorded"
                    ? "Recorded"
                    : status === "uploading"
                      ? "Analysing..."
                      : status === "error"
                        ? "Microphone issue"
                        : "Ready"}
            </Badge>
            <span className="font-mono text-small font-semibold text-ink-800">
              {formatTimer(elapsedSeconds)} / {formatTimer(maxSeconds)}
            </span>
          </div>

          <span className="text-caption text-ink-500">
            Maximum {maxSeconds} seconds
          </span>
        </div>

        {status === "error" && errorMessage && (
          <Alert variant="danger" title="Microphone unavailable">
            {errorMessage}
          </Alert>
        )}

        {autoStopped && status === "recorded" && (
          <Alert variant="info" title="Maximum duration reached">
            Recording stopped automatically at {maxSeconds} seconds.
          </Alert>
        )}

        {/* Live input level meter */}
        {status === "recording" && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-caption text-ink-600">
              <span>Input level</span>
              <span>{inputLevel}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Microphone input level"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={inputLevel}
              className="h-3 w-full overflow-hidden rounded-full bg-ink-100"
            >
              <div
                className="h-full rounded-full bg-brand-600 transition-all duration-100"
                style={{ width: `${inputLevel}%` }}
              />
            </div>
          </div>
        )}

        {/* Playback */}
        {audioUrl && (status === "recorded" || status === "uploading") && (
          <div className="rounded-xl border border-ink-200 bg-ink-50/50 p-3">
            <audio controls src={audioUrl} className="w-full" aria-label="Recorded audio playback" />
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {(status === "idle" || status === "error") && (
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void startRecording()}
              leftIcon={<Mic className="h-4 w-4" aria-hidden="true" />}
            >
              Start recording
            </Button>
          )}

          {status === "requesting-permission" && (
            <Button type="button" variant="primary" size="lg" loading>
              Waiting for microphone...
            </Button>
          )}

          {status === "recording" && (
            <Button
              type="button"
              variant="danger"
              size="lg"
              onClick={stopRecording}
              leftIcon={<Square className="h-4 w-4" aria-hidden="true" />}
            >
              Stop recording
            </Button>
          )}

          {(status === "recorded" || status === "uploading") && (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={status === "uploading"}
                onClick={() => void startRecording()}
                leftIcon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
              >
                Record again
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={status === "uploading"}
                onClick={discardRecording}
                leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
              >
                Discard
              </Button>
            </>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
