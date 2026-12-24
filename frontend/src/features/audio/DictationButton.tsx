import { useRef, type RefObject } from "react";
import { Mic, Square } from "lucide-react";
import { useChunkedRecorder } from "./useChunkedRecorder";

type TextField = HTMLInputElement | HTMLTextAreaElement;

interface DictationButtonProps {
  field: RefObject<TextField | null>;
  language: string;
  consultationId?: string;
  mode?: "patient" | "doctor";
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function DictationButton({
  field,
  language,
  consultationId,
  mode = "patient",
  value,
  onChange,
  disabled = false,
}: DictationButtonProps) {
  const insertRangeRef = useRef({ start: 0, end: 0, base: "" });
  const recorder = useChunkedRecorder({
    language,
    consultationId,
    mode,
    onSegmentText: (transcript) => {
      const { start, end, base } = insertRangeRef.current;
      const next = `${base.slice(0, start)}${transcript}${base.slice(end)}`;
      onChange(next);
      const cursor = start + transcript.length;
      requestAnimationFrame(() => {
        field.current?.focus();
        field.current?.setSelectionRange(cursor, cursor);
      });
    },
  });

  const begin = () => {
    const element = field.current;
    insertRangeRef.current = {
      start: element?.selectionStart ?? value.length,
      end: element?.selectionEnd ?? value.length,
      base: value,
    };
    void recorder.startRecording();
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={disabled || recorder.status === "requesting" || recorder.status === "processing"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => recorder.status === "recording" ? void recorder.finishRecording() : begin()}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${recorder.status === "recording" ? "bg-rose-100 text-rose-800" : "bg-sky-100 text-sky-900"}`}
        aria-label={recorder.status === "recording" ? "Finish dictation" : "Start dictation"}
      >
        {recorder.status === "recording" ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        {recorder.status === "recording" ? "Finish dictation" : "Dictate"}
      </button>
      {recorder.pendingParts > 0 && <p role="status" className="text-sm text-sky-800">Processing {recorder.pendingParts} parts...</p>}
      {recorder.message && <p role="alert" className="text-sm text-amber-900">{recorder.message}</p>}
      {recorder.segments.filter((segment) => segment.status === "failed").map((segment) => (
        <div key={segment.seq} className="flex flex-wrap items-center gap-2 text-sm text-rose-800">
          <span>{segment.error ?? "Could not transcribe this part, tap to retry"}</span>
          <button type="button" className="min-h-9 rounded-lg border border-rose-300 px-3 font-semibold" onClick={() => recorder.retrySegment(segment.seq)}>
            Retry part {segment.seq + 1}
          </button>
        </div>
      ))}
    </div>
  );
}