/**
 * ListenButton — plays text as speech via POST /api/tts with graceful fallbacks.
 *
 * Fallback order:
 *   1. POST /api/tts  (Sarvam bulbul:v3, labelled "AI voice")
 *   2. window.speechSynthesis  (device voice, labelled "Device voice")
 *   3. Text-only notice: "Audio is not available for this language yet."
 *
 * Rules:
 * - Audio NEVER starts automatically.
 * - A visible Stop button is shown while playing.
 * - All state is announced via aria-live.
 * - Only one audio instance plays at a time (stops any prior audio on mount).
 * - Object URLs are always revoked after use.
 * - Text is never cached on the client.
 */
import { useEffect, useRef, useState } from "react";
import { Square, Volume2, VolumeX } from "lucide-react";
import { getPatientStrings, isPatientTtsSupported } from "../../content/patientLanguage";
import { ApiError, synthesizeSpeech } from "../../lib/api";

export type ListenButtonPace = "slow" | "normal";

/** Map pace labels to Sarvam pace values (clamped 0.75–1.25 on backend) */
const PACE_MAP: Record<ListenButtonPace, number> = {
  slow: 0.85,
  normal: 1.0,
};

type AudioState = "idle" | "loading" | "playing" | "error";

export interface ListenButtonProps {
  /** The text to synthesize. Never added to any cache; used only for the current request. */
  text: string;
  /** BCP-47 language code, e.g. "mr-IN". */
  language: string;
  /** Language for patient-facing controls; defaults to English for doctor-side usage. */
  uiLanguage?: string;
  /** Whether the backend TTS is configured. If false, falls back to device voice. */
  ttsConfigured?: boolean;
  /** Override button label for accessibility. Defaults to "Listen". */
  label?: string;
  /** Initial playback pace. */
  initialPace?: ListenButtonPace;
  /** Show pace selector ("Slow" / "Normal"). Defaults to true. */
  showPaceSelector?: boolean;
  /** Extra CSS classes on the outer wrapper. */
  className?: string;
  /** Called after speech playback has actually started. */
  onPlaybackStart?: () => void;
  /** Called after the complete message has finished playing. */
  onPlaybackComplete?: () => void;
}

/** Module-level shared audio element — ensures only one plays at a time. */
let _sharedAudio: HTMLAudioElement | null = null;
// _sharedSynth is write-only intentionally; cancellation goes through speechSynthesis.cancel()
// eslint-disable-next-line @typescript-eslint/no-unused-vars
let _sharedSynth: SpeechSynthesisUtterance | null = null;

function stopAll() {
  if (_sharedAudio) {
    if (typeof _sharedAudio.pause === "function") {
      _sharedAudio.pause();
    }
    _sharedAudio = null;
  }
  if (_sharedSynth !== null) {
    _sharedSynth = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
}

export function ListenButton({
  text,
  language,
  uiLanguage = "en-IN",
  ttsConfigured = false,
  label,
  initialPace = "normal",
  showPaceSelector = true,
  className = "",
  onPlaybackStart,
  onPlaybackComplete,
}: ListenButtonProps) {
  const copy = getPatientStrings(uiLanguage).listen;
  const supportedLanguage = isPatientTtsSupported(language);
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [pace, setPace] = useState<ListenButtonPace>(initialPace);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<"ai" | "device" | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      stopAll();
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
    };
  }, []);

  function handleStop() {
    stopAll();
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    setAudioState("idle");
  }

  async function tryDeviceSpeech(): Promise<boolean> {
    if (typeof window === "undefined" || !window.speechSynthesis) return false;
    const voices = window.speechSynthesis.getVoices();
    // Best-effort: match language prefix (e.g. "mr" for "mr-IN")
    const langPrefix = language.split("-")[0].toLowerCase();
    const match = voices.find(
      (v) =>
        v.lang.toLowerCase() === language.toLowerCase() ||
        v.lang.toLowerCase().startsWith(langPrefix)
    );
    // No matching voice found and no voices at all for non-English — cannot play
    if (!match && language !== "en-IN") {
      return false;
    }
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = language;
    if (match) utter.voice = match;
    utter.rate = pace === "slow" ? 0.85 : 1.0;
    _sharedSynth = utter;
    setSourceLabel("device");
    setAudioState("playing");
    onPlaybackStart?.();
    utter.onend = () => {
      _sharedSynth = null;
      setAudioState("idle");
      setSourceLabel(null);
      onPlaybackComplete?.();
    };
    utter.onerror = () => {
      _sharedSynth = null;
      setAudioState("idle");
      setSourceLabel(null);
    };
    window.speechSynthesis.speak(utter);
    return true;
  }

  async function handlePlay() {
    if (!text.trim()) return;
    setErrorMsg(null);

    // Stop anything already playing
    handleStop();
    setAudioState("loading");

    // 1. Try server TTS
    if (ttsConfigured) {
      try {
        const buffer = await synthesizeSpeech({
          text,
          language,
          pace: PACE_MAP[pace],
        });
        const blob = new Blob([buffer], { type: "audio/wav" });
        const url = URL.createObjectURL(blob);
        objectUrlRef.current = url;

        const audio = new Audio(url);
        _sharedAudio = audio;
        setSourceLabel("ai");
        setAudioState("playing");

        audio.onended = () => {
          _sharedAudio = null;
          URL.revokeObjectURL(url);
          objectUrlRef.current = null;
          setAudioState("idle");
          setSourceLabel(null);
          onPlaybackComplete?.();
        };
        audio.onerror = () => {
          _sharedAudio = null;
          URL.revokeObjectURL(url);
          objectUrlRef.current = null;
          setAudioState("error");
          setErrorMsg(copy.audioError);
          setSourceLabel(null);
        };

        await audio.play();
        onPlaybackStart?.();
        return;
      } catch (err) {
        const code = err instanceof ApiError ? err.code : undefined;
        // Fall through to device voice if TTS not configured or language unsupported
        if (code !== "ai_not_configured" && code !== "tts_language_unsupported") {
          setAudioState("error");
          setErrorMsg(uiLanguage === "en-IN" && err instanceof ApiError ? err.message : copy.audioError);
          return;
        }
        // Otherwise fall through to device voice
      }
    }

    // 2. Try device speech synthesis
    const used = await tryDeviceSpeech();
    if (!used) {
      setAudioState("error");
      setErrorMsg(copy.audioUnavailable);
    }
  }

  const isPlaying = audioState === "playing";
  const isLoading = audioState === "loading";
  const ariaStatus =
    audioState === "loading"
      ? copy.loadingAudio
      : audioState === "playing"
        ? copy.playing
        : audioState === "error"
          ? errorMsg ?? copy.audioError
          : "";

  if (!supportedLanguage) {
    return <p role="note" className={`text-sm text-slate-600 ${className}`}>{copy.audioUnavailable}</p>;
  }

  return (
    <div className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      {/* Pace selector */}
      {showPaceSelector && !isPlaying && !isLoading && (
        <div
          className="flex items-center gap-1 rounded-lg border border-ink-200 bg-ink-50 p-0.5"
          role="group"
          aria-label={copy.playbackSpeed}
        >
          {(["slow", "normal"] as ListenButtonPace[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPace(p)}
              aria-pressed={pace === p}
              className={`min-h-[32px] rounded-md px-2.5 text-caption font-semibold transition-colors cursor-pointer ${
                pace === p
                  ? "bg-brand-600 text-white"
                  : "text-ink-700 hover:bg-ink-100"
              }`}
            >
              {p === "slow" ? copy.slow : copy.normal}
            </button>
          ))}
        </div>
      )}

      {/* Play / Stop button */}
      {isPlaying ? (
        <button
          type="button"
          onClick={handleStop}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-ink-300 bg-white px-4 text-small font-semibold text-ink-800 hover:bg-ink-50 cursor-pointer"
          aria-label={copy.stopAudio}
        >
          <Square className="h-4 w-4 text-brand-600" aria-hidden="true" />
          {copy.stop}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handlePlay()}
          disabled={isLoading || !text.trim()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 text-small font-semibold text-brand-800 hover:bg-brand-100 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          aria-label={label ?? copy.listen}
          aria-busy={isLoading}
        >
          {isLoading ? (
            <span
              className="h-4 w-4 animate-spin rounded-full border-2 border-brand-300 border-t-brand-700"
              aria-hidden="true"
            />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
          {isLoading ? copy.loading : (label ?? copy.listen)}
        </button>
      )}

      {/* Source badge */}
      {sourceLabel && (
        <span className="inline-flex items-center gap-1 rounded-full bg-info-50 px-2 py-0.5 text-caption font-semibold text-info-800">
          {sourceLabel === "ai" ? (
            <>
              <span aria-hidden="true">✦</span> {copy.aiVoice}
            </>
          ) : (
            <>
              <VolumeX className="h-3 w-3" aria-hidden="true" /> {copy.deviceVoice}
            </>
          )}
        </span>
      )}

      {/* Error message */}
      {audioState === "error" && errorMsg && (
        <span className="text-caption text-danger-700" role="alert">
          {errorMsg}
        </span>
      )}

      {/* Screen reader live region */}
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {ariaStatus}
      </span>
    </div>
  );
}
