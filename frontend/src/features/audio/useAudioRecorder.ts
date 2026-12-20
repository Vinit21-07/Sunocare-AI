import { useCallback, useEffect, useRef, useState } from "react";

export const AUDIO_MAX_SECONDS = 120;

const MIME_PREFERENCE_LIST = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
] as const;

export type RecorderStatus =
  | "idle"
  | "requesting-permission"
  | "recording"
  | "recorded"
  | "uploading"
  | "error";

export interface UseAudioRecorderResult {
  status: RecorderStatus;
  elapsedSeconds: number;
  maxSeconds: number;
  inputLevel: number;
  audioBlob: Blob | null;
  audioUrl: string | null;
  mimeType: string | null;
  errorMessage: string | null;
  autoStopped: boolean;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  discardRecording: () => void;
  setUploading: (uploading: boolean) => void;
}

function selectSupportedMimeType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  if (typeof MediaRecorder.isTypeSupported !== "function") return "";
  for (const mime of MIME_PREFERENCE_LIST) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return null;
}

function mapMediaErrorToMessage(err: unknown): string {
  const name =
    err && typeof err === "object" && "name" in err
      ? String((err as { name?: unknown }).name)
      : undefined;
  switch (name) {
    case "NotAllowedError":
    case "PermissionDeniedError":
      return (
        "Microphone permission was denied. In Chrome or Edge on Windows, click the lock or " +
        "microphone icon in the address bar, set Microphone to Allow, and reload."
      );
    case "NotFoundError":
    case "DevicesNotFoundError":
      return "No microphone was found. Please connect a microphone and try again.";
    case "NotReadableError":
    case "TrackStartError":
      return "Your microphone is in use by another app. Close other apps using the mic and try again.";
    case "SecurityError":
      return "Microphone access requires a secure context (HTTPS or localhost).";
    default:
      return "Could not access your microphone. Please check your browser and device settings.";
  }
}

export function useAudioRecorder(maxSeconds = AUDIO_MAX_SECONDS): UseAudioRecorderResult {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [inputLevel, setInputLevel] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [autoStopped, setAutoStopped] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioUrlRef = useRef<string | null>(null);

  const cleanupHardware = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setInputLevel(0);
  }, []);

  const revokeCurrentUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setAudioUrl(null);
  }, []);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupHardware();
      revokeCurrentUrl();
    };
  }, [cleanupHardware, revokeCurrentUrl]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    cleanupHardware();
  }, [cleanupHardware]);

  const discardRecording = useCallback(() => {
    cleanupHardware();
    revokeCurrentUrl();
    chunksRef.current = [];
    setAudioBlob(null);
    setMimeType(null);
    setElapsedSeconds(0);
    setErrorMessage(null);
    setAutoStopped(false);
    setStatus("idle");
  }, [cleanupHardware, revokeCurrentUrl]);

  const startRecording = useCallback(async () => {
    setErrorMessage(null);
    setAutoStopped(false);
    revokeCurrentUrl();
    setAudioBlob(null);
    setElapsedSeconds(0);

    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setStatus("error");
      setErrorMessage("Microphone recording requires a secure context (HTTPS or localhost).");
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function" ||
      typeof MediaRecorder === "undefined"
    ) {
      setStatus("error");
      setErrorMessage(
        "Your browser does not support audio recording. Please use a recent version of Chrome, Edge, or Firefox."
      );
      return;
    }

    const supportedMime = selectSupportedMimeType();
    if (supportedMime === null) {
      setStatus("error");
      setErrorMessage(
        "No supported audio recording format was found in this browser. Please try Chrome or Edge."
      );
      return;
    }

    setStatus("requesting-permission");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      cleanupHardware();
      setStatus("error");
      setErrorMessage(mapMediaErrorToMessage(err));
      return;
    }

    streamRef.current = stream;

    // Set up Web Audio AnalyserNode for live level meter
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      try {
        const ctx = new AudioCtx();
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);

        const updateLevel = () => {
          analyser.getByteTimeDomainData(dataArray);
          let sumSquares = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const normalized = (dataArray[i] - 128) / 128;
            sumSquares += normalized * normalized;
          }
          const rms = Math.sqrt(sumSquares / dataArray.length);
          setInputLevel(Math.min(100, Math.round(rms * 250)));
          rafRef.current = requestAnimationFrame(updateLevel);
        };
        rafRef.current = requestAnimationFrame(updateLevel);
      } catch {
        // Non-fatal: recording still works without the visual meter
      }
    }

    chunksRef.current = [];
    const options: MediaRecorderOptions = supportedMime ? { mimeType: supportedMime } : {};
    const recorder = new MediaRecorder(stream, options);
    recorderRef.current = recorder;

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const finalMime = recorder.mimeType || supportedMime || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      setAudioBlob(blob);
      setAudioUrl(url);
      setMimeType(finalMime);
      setStatus("recorded");
      cleanupHardware();
    };

    recorder.onerror = () => {
      cleanupHardware();
      setStatus("error");
      setErrorMessage("Recording failed unexpectedly. Please try again.");
    };

    recorder.start(250);
    setStatus("recording");

    const startedAt = Date.now();
    timerRef.current = setInterval(() => {
      const secs = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(secs);
      if (secs >= maxSeconds) {
        setAutoStopped(true);
        stopRecording();
      }
    }, 250);
  }, [cleanupHardware, maxSeconds, revokeCurrentUrl, stopRecording]);

  const setUploading = useCallback((uploading: boolean) => {
    setStatus((prev) => {
      if (uploading) return "uploading";
      return prev === "uploading" ? "recorded" : prev;
    });
  }, []);

  return {
    status,
    elapsedSeconds,
    maxSeconds,
    inputLevel,
    audioBlob,
    audioUrl,
    mimeType,
    errorMessage,
    autoStopped,
    startRecording,
    stopRecording,
    discardRecording,
    setUploading,
  };
}
