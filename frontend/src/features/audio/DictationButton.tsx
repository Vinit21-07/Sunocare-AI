import { useRef, type RefObject } from "react";
import { Mic, Square } from "lucide-react";
import { formatPatientText, getPatientStrings, localizePatientRecorderMessage } from "../../content/patientLanguage";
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
  const uiLanguage = mode === "patient" ? language : "en-IN";
  const copy = getPatientStrings(uiLanguage).audio;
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
  const recorderMessage = mode === "patient"
    ? localizePatientRecorderMessage(recorder.message, language)
    : recorder.message;
  const segmentError = (message: string | undefined) => mode === "patient"
    ? localizePatientRecorderMessage(message ?? null, language) ?? copy.failedPart
    : message ?? copy.failedPart;

  return (
    <div className="space-y-2">
      <button
        type="button"
        disabled={disabled || recorder.status === "requesting" || recorder.status === "processing"}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => recorder.status === "recording" ? void recorder.finishRecording() : begin()}
        className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${recorder.status === "recording" ? "bg-rose-100 text-rose-800" : "bg-sky-100 text-sky-900"}`}
        aria-label={recorder.status === "recording" ? copy.finishDictation : copy.dictation}
      >
        {recorder.status === "recording" ? <Square className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        {recorder.status === "recording" ? copy.finishDictation : copy.dictation}
      </button>
      {recorder.pendingParts > 0 && <p role="status" className="text-sm text-sky-800">{formatPatientText(copy.processing, { count: recorder.pendingParts }, uiLanguage)}</p>}
      {recorderMessage && <p role="alert" className="text-sm text-amber-900">{recorderMessage}</p>}
      {recorder.segments.filter((segment) => segment.status === "failed").map((segment) => (
        <div key={segment.seq} className="flex flex-wrap items-center gap-2 text-sm text-rose-800">
          <span>{segmentError(segment.error)}</span>
          <button type="button" className="min-h-9 rounded-lg border border-rose-300 px-3 font-semibold" onClick={() => recorder.retrySegment(segment.seq)}>
            {formatPatientText(copy.retryPart, { number: segment.seq + 1 }, uiLanguage)}
          </button>
        </div>
      ))}
    </div>
  );
}