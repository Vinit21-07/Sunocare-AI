import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Square } from "lucide-react";
import { useChunkedRecorder, type ChunkRecorderStatusUpdate } from "./useChunkedRecorder";

export interface LongVoiceRecorderProps {
  mode: "patient" | "doctor";
  language: string;
  consultationId?: string;
  retainAudio?: boolean;
  onTranscriptChange?: (original: string, edited: string) => void;
  onFullRecording?: (recording: Blob) => void;
  onTypeInstead?: () => void;
  onStatus?: (status: ChunkRecorderStatusUpdate) => void;
}

const patientEncouragement: Record<string, string> = {
  "hi-IN": "अपना समय लें। बोलते रहें। आप विराम ले सकते हैं।",
  "mr-IN": "निवांत बोला. बोलत राहा. तुम्ही थांबू शकता.",
};

function formatElapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

export function LongVoiceRecorder({
  mode,
  language,
  consultationId,
  retainAudio = false,
  onTranscriptChange,
  onFullRecording,
  onTypeInstead,
  onStatus,
}: LongVoiceRecorderProps) {
  const [edited, setEdited] = useState("");
  const [userEdited, setUserEdited] = useState(false);
  const originalRef = useRef("");
  const recorder = useChunkedRecorder({
    language,
    consultationId,
    mode,
    keepFullRecording: mode === "doctor" || retainAudio,
    onSegmentText: (original) => {
      originalRef.current = original;
      if (!userEdited) setEdited(original);
      onTranscriptChange?.(original, userEdited ? edited : original);
    },
    onFullRecording,
    onStatus,
  });

  useEffect(() => {
    if (recorder.status === "done") {
      onTranscriptChange?.(originalRef.current, edited);
    }
  }, [edited, onTranscriptChange, recorder.status]);

  const running = recorder.status === "recording";
  const canEditTranscript = recorder.status === "done"
    && recorder.pendingParts === 0
    && recorder.segments.length > 0
    && recorder.segments.every((segment) => segment.status === "done");
  const transcriptHasFailedPart = recorder.segments.some((segment) => segment.status === "failed");
  const speakingText = patientEncouragement[language] ?? "Take your time. Keep talking. You can pause.";
  const glow = Math.min(42, Math.round(recorder.loudness * 42));

  return (
    <section className="w-full rounded-3xl border border-sky-100 bg-white p-5 shadow-sm" aria-label="Long voice recorder">
      {mode === "patient" && <p className="mb-5 text-center text-lg font-semibold text-slate-700">{speakingText}</p>}
      <div className="flex flex-col items-center gap-3">
        <div
          className={`grid h-32 w-32 place-items-center rounded-full bg-sky-100 transition-transform ${running ? "scale-105" : "scale-100"}`}
          style={{ boxShadow: running ? `0 0 ${glow}px ${glow / 2}px rgba(14,165,233,.34)` : undefined }}
          aria-hidden="true"
        >
          <Mic className="h-12 w-12 text-sky-700" />
        </div>
        <p className="text-2xl font-bold tabular-nums text-slate-800" aria-live="polite">
          {formatElapsed(recorder.elapsedSeconds)}
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          {(recorder.status === "idle" || recorder.status === "done" || recorder.status === "error") && (
            <button
              type="button"
              onClick={() => {
                originalRef.current = "";
                setEdited("");
                setUserEdited(false);
                void recorder.startRecording();
              }}
              className="min-h-14 rounded-full bg-sky-700 px-7 text-lg font-bold text-white"
            >
              <Mic className="mr-2 inline h-5 w-5" /> Start speaking
            </button>
          )}
          {running && (
            <>
              <button type="button" onClick={() => void recorder.pauseRecording()} className="min-h-14 rounded-full border border-slate-300 px-6 text-lg font-semibold text-slate-800">
                <Pause className="mr-2 inline h-5 w-5" /> Pause
              </button>
              <button type="button" onClick={() => void recorder.finishRecording()} className="min-h-14 rounded-full bg-sky-700 px-6 text-lg font-semibold text-white">
                <Square className="mr-2 inline h-5 w-5" /> Finish
              </button>
            </>
          )}
          {recorder.status === "paused" && (
            <>
              <button type="button" onClick={() => void recorder.resumeRecording()} className="min-h-14 rounded-full bg-sky-700 px-6 text-lg font-semibold text-white">
                <Play className="mr-2 inline h-5 w-5" /> Resume
              </button>
              <button type="button" onClick={() => void recorder.finishRecording()} className="min-h-14 rounded-full border border-slate-300 px-6 text-lg font-semibold text-slate-800">
                <Square className="mr-2 inline h-5 w-5" /> Finish
              </button>
            </>
          )}
        </div>
      </div>

      {recorder.pendingParts > 0 && (
        <p className="mt-4 text-center font-medium text-sky-800" role="status">
          Processing {recorder.pendingParts} parts...
        </p>
      )}
      {recorder.message && <p role="alert" className="mt-3 rounded-xl bg-amber-50 p-3 text-center text-amber-900">{recorder.message}</p>}

      {recorder.segments.length > 0 && (
        <ol className="mt-5 space-y-2" aria-label="Transcription parts">
          {recorder.segments.map((segment) => (
            <li key={segment.seq} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-700">Part {segment.seq + 1}</span>
                {segment.status === "failed" && (
                  <button type="button" onClick={() => recorder.retrySegment(segment.seq)} className="min-h-10 rounded-lg border border-rose-300 px-4 font-semibold text-rose-900">
                    Retry part {segment.seq + 1}
                  </button>
                )}
              </div>
              {segment.status === "failed" ? (
                <p className="mt-1 text-sm text-rose-900">{segment.error ?? "Could not transcribe this part, tap to retry"}</p>
              ) : segment.text ? (
                <p className="mt-1 whitespace-pre-wrap text-slate-800">{segment.text}</p>
              ) : (
                <p className="mt-1 text-sm text-slate-600">{segment.status === "queued" ? "Waiting to transcribe…" : "Transcribing this part…"}</p>
              )}
            </li>
          ))}
        </ol>
      )}

      <div className="mt-5">
        <label htmlFor="voice-transcript" className="mb-2 block font-semibold text-slate-800">
          {mode === "doctor" ? "Message transcript" : "Your words (editable after transcription)"}
        </label>
        <textarea
          id="voice-transcript"
          rows={5}
          value={edited}
          onChange={(event) => {
            setUserEdited(true);
            setEdited(event.target.value);
            onTranscriptChange?.(originalRef.current, event.target.value);
          }}
          readOnly={!canEditTranscript || transcriptHasFailedPart}
          className="w-full rounded-2xl border border-slate-300 p-4 text-base leading-7 text-slate-900 read-only:bg-slate-50"
          placeholder="Your words will appear here as parts are transcribed."
        />
        {!canEditTranscript && recorder.segments.length > 0 && (
          <p className="mt-2 text-sm text-slate-600">The combined transcript becomes editable after all parts finish successfully. Your original words remain preserved.</p>
        )}
      </div>

      {mode === "patient" && onTypeInstead && (
        <button type="button" disabled={running || recorder.status === "requesting" || recorder.status === "paused" || recorder.status === "processing"} onClick={onTypeInstead} className="mt-4 min-h-11 text-base font-semibold text-sky-800 underline disabled:cursor-not-allowed disabled:opacity-50">
          Type instead
        </button>
      )}
      {recorder.status === "done" && recorder.segments.length > 0 && (
        <p className="mt-3 text-sm text-slate-600">AI-generated transcription. Please check that it matches your words.</p>
      )}
    </section>
  );
}