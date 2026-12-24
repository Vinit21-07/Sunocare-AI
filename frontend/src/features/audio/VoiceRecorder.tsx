import { Mic, RotateCcw, Square, Trash2 } from "lucide-react";
import { Alert, Badge, Button, Card, CardBody, Skeleton } from "../../components/ui";
import { type UseAudioRecorderResult } from "./useAudioRecorder";

export interface VoiceRecorderProps {
  recorder: UseAudioRecorderResult;
  limitsLoading?: boolean;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function VoiceRecorder({ recorder, limitsLoading = false }: VoiceRecorderProps) {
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

          {limitsLoading ? (
            <Skeleton className="h-4 w-56" />
          ) : (
            <span className="text-caption text-ink-600">
              Record up to {maxSeconds} seconds. You can record several short messages.
            </span>
          )}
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
        <div className="flex flex-col items-center justify-center gap-4 pt-2">
          {(status === "idle" || status === "error") && (
            <button
              type="button"
              onClick={() => void startRecording()}
              aria-label="Start recording"
              className="group relative flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-brand-600 to-accent-600 text-white shadow-lg transition-transform duration-150 hover:scale-105 active:scale-95 cursor-pointer"
            >
              <Mic className="h-8 w-8" aria-hidden="true" />
            </button>
          )}

          {status === "requesting-permission" && (
            <Button type="button" variant="primary" size="lg" loading>
              Waiting for microphone...
            </Button>
          )}

          {status === "recording" && (
            <div className="relative flex items-center justify-center">
              <span
                aria-hidden="true"
                className="absolute h-24 w-24 animate-ping rounded-full bg-danger-600/25"
              />
              <button
                type="button"
                onClick={stopRecording}
                aria-label="Stop recording"
                className="relative flex h-20 w-20 items-center justify-center rounded-full bg-danger-600 text-white shadow-lg transition-transform duration-150 hover:bg-danger-700 active:scale-95 cursor-pointer"
              >
                <Square className="h-7 w-7 fill-current" aria-hidden="true" />
              </button>
            </div>
          )}

          {(status === "recorded" || status === "uploading") && (
            <div className="flex flex-wrap items-center justify-center gap-3">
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
            </div>
          )}
        </div>
      </CardBody>
    </Card>
  );
}
