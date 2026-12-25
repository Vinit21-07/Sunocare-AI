import { useCallback, useEffect, useRef, useState } from "react";
import { transcribeAudio } from "../../lib/api";

import {
  getSegmentCutReason,
  joinOrderedTranscript,
  segmentErrorMessage,
  transcribeSegmentWithRetry,
} from "./chunking";

export type ChunkRecorderStatus =
  | "idle"
  | "requesting"
  | "recording"
  | "paused"
  | "processing"
  | "done"
  | "error";

export interface VoiceSegment {
  seq: number;
  durationSeconds: number;
  blob: Blob;
  text: string;
  status: "queued" | "processing" | "done" | "failed";
  error?: string;
}

export interface ChunkRecorderStatusUpdate {
  status: ChunkRecorderStatus;
  elapsedSeconds: number;
  loudness: number;
  pendingParts: number;
  message: string | null;
}

export interface UseChunkedRecorderOptions {
  language: string;
  consultationId?: string;
  mode?: "patient" | "doctor";
  keepFullRecording?: boolean;
  onSegmentText?: (joinedTranscript: string, segments: VoiceSegment[]) => void;
  onStatus?: (status: ChunkRecorderStatusUpdate) => void;
  onFullRecording?: (recording: Blob) => void;
}

interface SegmentJob {
  seq: number;
  durationSeconds: number;
  blob: Blob;
}

interface WakeLockHandle {
  release(): Promise<void>;
}

const MAX_UPLOAD_CONCURRENCY = 2;

function makeSessionId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `session_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}

function recorderOptions(audioBitsPerSecond?: number): MediaRecorderOptions {
  const options: MediaRecorderOptions = {};
  if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
    options.mimeType = "audio/webm;codecs=opus";
  } else if (MediaRecorder.isTypeSupported("audio/webm")) {
    options.mimeType = "audio/webm";
  }
  if (audioBitsPerSecond) options.audioBitsPerSecond = audioBitsPerSecond;
  return options;
}

export function useChunkedRecorder({
  language,
  consultationId,
  mode = "patient",
  keepFullRecording = false,
  onSegmentText,
  onStatus,
  onFullRecording,
}: UseChunkedRecorderOptions) {
  const [segments, setSegmentState] = useState<VoiceSegment[]>([]);
  const [status, setStatus] = useState<ChunkRecorderStatus>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [loudness, setLoudness] = useState(0);
  const [pendingParts, setPendingParts] = useState(0);
  const [message, setMessage] = useState<string | null>(null);

  const segmentsRef = useRef<VoiceSegment[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const segmentRecorderRef = useRef<MediaRecorder | null>(null);
  const fullRecorderRef = useRef<MediaRecorder | null>(null);
  const fullChunksRef = useRef<Blob[]>([]);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);
  const rafRef = useRef<number | null>(null);
  const sessionIdRef = useRef(makeSessionId());
  const seqRef = useRef(0);
  const segmentStartedAtRef = useRef(0);
  const sessionStartedAtRef = useRef(0);
  const accumulatedSessionMsRef = useRef(0);
  const silentStartedAtRef = useRef<number | null>(null);
  const recordingRef = useRef(false);
  const pausedRef = useRef(false);
  const finishedRef = useRef(false);
  const cuttingRef = useRef(false);
  const fullRecordingDoneRef = useRef(true);
  const pendingRef = useRef<SegmentJob[]>([]);
  const activeUploadsRef = useRef(0);
  const pendingCountRef = useRef(0);
  const onSegmentTextRef = useRef(onSegmentText);
  const onStatusRef = useRef(onStatus);
  const onFullRecordingRef = useRef(onFullRecording);
  const latestStatusRef = useRef<ChunkRecorderStatus>("idle");
  const latestMessageRef = useRef<string | null>(null);

  useEffect(() => { onSegmentTextRef.current = onSegmentText; }, [onSegmentText]);
  useEffect(() => { onStatusRef.current = onStatus; }, [onStatus]);
  useEffect(() => { onFullRecordingRef.current = onFullRecording; }, [onFullRecording]);

  const notify = useCallback((nextStatus: ChunkRecorderStatus, nextMessage = latestMessageRef.current) => {
    latestStatusRef.current = nextStatus;
    latestMessageRef.current = nextMessage;
    setStatus(nextStatus);
    setMessage(nextMessage);
    onStatusRef.current?.({
      status: nextStatus,
      elapsedSeconds: elapsedSeconds,
      loudness,
      pendingParts: pendingCountRef.current,
      message: nextMessage,
    });
  }, [elapsedSeconds, loudness]);

  const updateSegments = useCallback((update: (current: VoiceSegment[]) => VoiceSegment[]) => {
    const next = update(segmentsRef.current);
    segmentsRef.current = next;
    setSegmentState(next);
    return next;
  }, []);

  const updatePendingCount = useCallback(() => {
    const count = pendingRef.current.length + activeUploadsRef.current;
    pendingCountRef.current = count;
    setPendingParts(count);
    onStatusRef.current?.({
      status: latestStatusRef.current,
      elapsedSeconds,
      loudness,
      pendingParts: count,
      message: latestMessageRef.current,
    });
  }, [elapsedSeconds, loudness]);

  const maybeComplete = useCallback(() => {
    if (
      finishedRef.current &&
      pendingRef.current.length === 0 &&
      activeUploadsRef.current === 0 &&
      segmentRecorderRef.current === null &&
      fullRecorderRef.current === null &&
      fullRecordingDoneRef.current
    ) {
      recordingRef.current = false;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      void audioContextRef.current?.close();
      audioContextRef.current = null;
      notify("done", latestMessageRef.current);
    }
  }, [notify]);

  const uploadJob = useCallback(async (job: SegmentJob) => {
    activeUploadsRef.current += 1;
    updatePendingCount();
    updateSegments((current) => current.map((segment) =>
      segment.seq === job.seq ? { ...segment, status: "processing", error: undefined } : segment
    ));

    const result = await transcribeSegmentWithRetry(() =>
      transcribeAudio(job.blob, `segment-${job.seq}.webm`, {
        language,
        consultationId,
        sessionId: sessionIdRef.current,
        seq: job.seq,
      })
    );

    activeUploadsRef.current -= 1;
    if (result.ok) {
      const next = updateSegments((current) => current.map((segment) =>
        segment.seq === job.seq
          ? { ...segment, status: "done", text: result.value.transcript }
          : segment
      ));
      const joined = joinOrderedTranscript(next.filter((segment) => segment.status === "done"));
      onSegmentTextRef.current?.(joined, next);
    } else {
      const failure = result.error as { code?: string } | undefined;
      const errorText = segmentErrorMessage(result.error, mode === "patient" ? language : "en-IN");
      updateSegments((current) => current.map((segment) =>
        segment.seq === job.seq ? { ...segment, status: "failed", error: errorText } : segment
      ));
      if (failure?.code === "session_limit_reached") {
        latestMessageRef.current = errorText;
        setMessage(errorText);
        if (recordingRef.current) void finishRecording();
      } else if (failure?.code === "ai_not_configured") {
        latestMessageRef.current = errorText;
        setMessage(errorText);
      }
    }
    updatePendingCount();
    pumpQueueRef.current();
    maybeComplete();
  }, [consultationId, language, maybeComplete, updatePendingCount, updateSegments]);

  const pumpQueueRef = useRef<() => void>(() => undefined);
  pumpQueueRef.current = () => {
    while (activeUploadsRef.current < MAX_UPLOAD_CONCURRENCY && pendingRef.current.length > 0) {
      const job = pendingRef.current.shift();
      if (job) void uploadJob(job);
    }
    updatePendingCount();
    maybeComplete();
  };

  const enqueueJob = useCallback((job: SegmentJob) => {
    updateSegments((current) => {
      const existing = current.find((segment) => segment.seq === job.seq);
      const nextItem: VoiceSegment = {
        ...job,
        text: existing?.text ?? "",
        status: "queued",
      };
      return existing
        ? current.map((segment) => segment.seq === job.seq ? nextItem : segment)
        : [...current, nextItem].sort((a, b) => a.seq - b.seq);
    });
    pendingRef.current.push(job);
    pumpQueueRef.current();
  }, [updateSegments]);

  const releaseWakeLock = useCallback(async () => {
    const lock = wakeLockRef.current;
    wakeLockRef.current = null;
    if (lock) await lock.release().catch(() => undefined);
  }, []);

  const acquireWakeLock = useCallback(async () => {
    try {
      const wakeLock = (navigator as unknown as {
        wakeLock?: { request(type: "screen"): Promise<WakeLockHandle> };
      }).wakeLock;
      wakeLockRef.current = await wakeLock?.request("screen") ?? null;
    } catch {
      wakeLockRef.current = null;
    }
  }, []);

  const startSegmentRecorder = useCallback(() => {
    const stream = streamRef.current;
    if (!stream || pausedRef.current || finishedRef.current) return;
    try {
      const recorder = new MediaRecorder(stream, recorderOptions());
      const chunks: Blob[] = [];
      const startedAt = performance.now();
      segmentStartedAtRef.current = startedAt;
      segmentRecorderRef.current = recorder;
      silentStartedAtRef.current = null;
      cuttingRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        latestMessageRef.current = "Recording stopped unexpectedly. Your completed parts are still saved.";
        setMessage(latestMessageRef.current);
      };
      recorder.onstop = () => {
        const stoppedAt = performance.now();
        const wasCurrentRecorder = segmentRecorderRef.current === recorder;
        if (wasCurrentRecorder) {
          segmentRecorderRef.current = null;
          cuttingRef.current = false;
        }
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const durationSeconds = Math.max(1, Math.ceil((stoppedAt - startedAt) / 1000));
        if (blob.size > 0) {
          const seq = seqRef.current++;
          enqueueJob({ seq, durationSeconds, blob });
        }
        if (wasCurrentRecorder && !pausedRef.current && !finishedRef.current && recordingRef.current) {
          startSegmentRecorder();
        }
        maybeComplete();
      };
      recorder.start();
    } catch {
      latestMessageRef.current = "Your browser could not start the microphone recording.";
      notify("error", latestMessageRef.current);
      void finishRecording();
    }
  }, [enqueueJob, maybeComplete, notify]);

  const stopCurrentSegment = useCallback(() => {
    const recorder = segmentRecorderRef.current;
    if (recorder && recorder.state !== "inactive" && !cuttingRef.current) {
      cuttingRef.current = true;
      recorder.stop();
    }
  }, []);

  const readRms = useCallback(() => {
    const analyser = analyserRef.current;
    if (!analyser) return 0;
    const samples = new Uint8Array(analyser.fftSize);
    analyser.getByteTimeDomainData(samples);
    let sumSquares = 0;
    for (const sample of samples) {
      const normalized = (sample - 128) / 128;
      sumSquares += normalized * normalized;
    }
    return Math.sqrt(sumSquares / samples.length);
  }, []);

  const monitorRef = useRef<() => void>(() => undefined);
  monitorRef.current = () => {
    if (!recordingRef.current || pausedRef.current) return;
    const now = performance.now();
    const rms = readRms();
    setLoudness(Math.min(1, rms * 8));
    const elapsed = accumulatedSessionMsRef.current + (now - sessionStartedAtRef.current);
    setElapsedSeconds(Math.floor(elapsed / 1000));

    if (!cuttingRef.current && segmentRecorderRef.current) {
      const segmentElapsed = now - segmentStartedAtRef.current;
      if (rms < 0.035) {
        silentStartedAtRef.current ??= now;
      } else {
        silentStartedAtRef.current = null;
      }
      const silenceMs = silentStartedAtRef.current === null ? 0 : now - silentStartedAtRef.current;
      if (getSegmentCutReason(segmentElapsed, rms, silenceMs)) stopCurrentSegment();
    }
    rafRef.current = requestAnimationFrame(() => monitorRef.current());
  };

  const finishRecording = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    recordingRef.current = false;
    pausedRef.current = false;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    stopCurrentSegment();
    const fullRecorder = fullRecorderRef.current;
    if (fullRecorder && fullRecorder.state !== "inactive") fullRecorder.stop();
    await releaseWakeLock();
    if (pendingRef.current.length || activeUploadsRef.current) notify("processing");
    else notify("processing");
    maybeComplete();
  }, [maybeComplete, notify, releaseWakeLock, stopCurrentSegment]);

  const startRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      notify("error", "Voice recording is not supported in this browser. Please type instead.");
      return;
    }
    notify("requesting", null);
    setElapsedSeconds(0);
    setLoudness(0);
    setSegmentState([]);
    segmentsRef.current = [];
    pendingRef.current = [];
    activeUploadsRef.current = 0;
    pendingCountRef.current = 0;
    setPendingParts(0);
    seqRef.current = 0;
    sessionIdRef.current = makeSessionId();
    finishedRef.current = false;
    pausedRef.current = false;
    fullRecordingDoneRef.current = !keepFullRecording;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const context = new AudioContext();
      audioContextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      analyserRef.current = analyser;
      for (const track of stream.getAudioTracks()) {
        track.addEventListener("ended", () => {
          if (!finishedRef.current) {
            latestMessageRef.current = "Microphone disconnected. Your completed parts are still saved.";
            setMessage(latestMessageRef.current);
            void finishRecording();
          }
        });
      }
      if (keepFullRecording) {
        const fullRecorder = new MediaRecorder(stream, recorderOptions(24_000));
        fullRecorderRef.current = fullRecorder;
        fullChunksRef.current = [];
        fullRecordingDoneRef.current = false;
        fullRecorder.ondataavailable = (event) => {
          if (event.data.size > 0) fullChunksRef.current.push(event.data);
        };
        fullRecorder.onstop = () => {
          const blob = new Blob(fullChunksRef.current, { type: fullRecorder.mimeType || "audio/webm" });
          fullChunksRef.current = [];
          fullRecorderRef.current = null;
          fullRecordingDoneRef.current = true;
          if (blob.size > 0) onFullRecordingRef.current?.(blob);
          maybeComplete();
        };
        fullRecorder.start();
      } else {
        fullRecorderRef.current = null;
      }
      recordingRef.current = true;
      sessionStartedAtRef.current = performance.now();
      accumulatedSessionMsRef.current = 0;
      notify("recording", null);
      startSegmentRecorder();
      void acquireWakeLock();
      monitorRef.current();
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      const name = (error as { name?: string })?.name;
      const errorMessage = name === "NotAllowedError" || name === "PermissionDeniedError"
        ? "Microphone permission was denied. Allow microphone access or type instead."
        : "Could not access the microphone. Check your device and try again.";
      notify("error", errorMessage);
    }
  }, [acquireWakeLock, finishRecording, keepFullRecording, notify, startSegmentRecorder]);

  const pauseRecording = useCallback(async () => {
    if (!recordingRef.current || pausedRef.current) return;
    pausedRef.current = true;
    recordingRef.current = false;
    accumulatedSessionMsRef.current += performance.now() - sessionStartedAtRef.current;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    stopCurrentSegment();
    if (fullRecorderRef.current?.state === "recording") fullRecorderRef.current.pause();
    streamRef.current?.getAudioTracks().forEach((track) => { track.enabled = false; });
    await releaseWakeLock();
    notify("paused");
  }, [notify, releaseWakeLock, stopCurrentSegment]);

  const resumeRecording = useCallback(async () => {
    if (!pausedRef.current || finishedRef.current) return;
    streamRef.current?.getAudioTracks().forEach((track) => { track.enabled = true; });
    if (fullRecorderRef.current?.state === "paused") fullRecorderRef.current.resume();
    pausedRef.current = false;
    recordingRef.current = true;
    sessionStartedAtRef.current = performance.now();
    notify("recording", null);
    startSegmentRecorder();
    void acquireWakeLock();
    monitorRef.current();
  }, [acquireWakeLock, notify, startSegmentRecorder]);

  const retrySegment = useCallback((seq: number) => {
    const segment = segmentsRef.current.find((item) => item.seq === seq);
    if (!segment || segment.status !== "failed") return;
    notify("processing", null);
    enqueueJob({ seq, durationSeconds: segment.durationSeconds, blob: segment.blob });
  }, [enqueueJob, notify]);

  useEffect(() => {
    if (pendingParts === 0 || !["recording", "paused", "processing"].includes(status)) return;
    const preventClose = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", preventClose);
    return () => window.removeEventListener("beforeunload", preventClose);
  }, [pendingParts, status]);

  useEffect(() => () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    void audioContextRef.current?.close();
    void wakeLockRef.current?.release();
  }, []);

  return {
    segments,
    transcript: joinOrderedTranscript(segments.filter((segment) => segment.status === "done")),
    status,
    elapsedSeconds,
    loudness,
    pendingParts,
    message,
    startRecording,
    pauseRecording,
    resumeRecording,
    finishRecording,
    retrySegment,
    mode,
  };
}