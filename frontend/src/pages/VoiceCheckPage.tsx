import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { Check, CheckCircle2, Copy, Info, Languages, ShieldCheck } from "lucide-react";
import { AppShell } from "../components/layout";
import {
  TranslationPanel,
  type TranslationDirection,
} from "../components/translate/TranslationPanel";
import {
  AIGeneratedBadge,
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  Input,
  LanguageChip,
  ListenButton,
} from "../components/ui";
import { patientNavItems } from "../config/navigation";
import { AUDIO_MAX_SECONDS, useAudioRecorder } from "../features/audio/useAudioRecorder";
import { VoiceRecorder } from "../features/audio/VoiceRecorder";
import { useAuth } from "../features/auth/AuthContext";
import {
  ApiError,
  type AudioCheckResponse,
  checkAudio,
  fetchAiStatus,
  fetchAudioLimits,
  transcribeAudio,
  type TranscribeResponse,
} from "../lib/api";

const languageLabels: Record<string, { native: string; english: string }> = {
  "mr-IN": { native: "मराठी", english: "Marathi" },
  "hi-IN": { native: "हिन्दी", english: "Hindi" },
  "en-IN": { native: "English", english: "English" },
};

const TTS_LANGUAGE_OPTIONS = [
  { code: "en-IN", label: "English" },
  { code: "mr-IN", label: "Marathi" },
  { code: "hi-IN", label: "Hindi" },
];

export function VoiceCheckPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const limitsQuery = useQuery({
    queryKey: ["audio", "limits"],
    queryFn: fetchAudioLimits,
  });

  const aiStatusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: fetchAiStatus,
  });

  const maxSeconds = limitsQuery.data?.max_seconds ?? AUDIO_MAX_SECONDS;
  const recorder = useAudioRecorder(maxSeconds);

  const [analysisResult, setAnalysisResult] = useState<AudioCheckResponse | null>(null);
  const [analyseError, setAnalyseError] = useState<string | null>(null);

  const [transcribeResult, setTranscribeResult] = useState<TranscribeResponse | null>(null);
  const [transcribeError, setTranscribeError] = useState<{
    message: string;
    code?: string;
    status?: number;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [showTranslator, setShowTranslator] = useState(false);
  const [ttsText, setTtsText] = useState("");
  const [ttsLang, setTtsLang] = useState("en-IN");

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const getFileExtension = () => {
    if (recorder.mimeType?.includes("mp4")) return "m4a";
    if (recorder.mimeType?.includes("ogg")) return "ogg";
    return "webm";
  };

  const handleAnalyse = async () => {
    if (!recorder.audioBlob || recorder.status === "uploading") return;
    setAnalyseError(null);
    setAnalysisResult(null);
    recorder.setUploading(true);

    try {
      const result = await checkAudio(recorder.audioBlob, `voice-check.${getFileExtension()}`);
      setAnalysisResult(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setAnalyseError(err.message);
      } else {
        setAnalyseError("Could not analyse recording. Please try again.");
      }
    } finally {
      recorder.setUploading(false);
    }
  };

  const handleTranscribe = async () => {
    if (!recorder.audioBlob || recorder.status === "uploading") return;
    setTranscribeError(null);
    setTranscribeResult(null);
    setCopied(false);
    recorder.setUploading(true);

    try {
      const result = await transcribeAudio(
        recorder.audioBlob,
        `voice-check.${getFileExtension()}`
      );
      setTranscribeResult(result);
    } catch (err) {
      if (err instanceof ApiError) {
        let message = err.message;
        if (err.code === "ai_not_configured") {
          message = "Speech recognition is not configured on this server";
        } else if (err.code === "ai_rate_limited" || err.status === 429) {
          message = "Too many requests right now. Please wait a moment and try again.";
        } else if (err.code === "ai_timeout" || err.status === 504) {
          message = "Speech recognition timed out. Please try again.";
        } else if (err.code === "missing_preferred_language") {
          message = "Choose your preferred language in your profile first.";
        }
        setTranscribeError({ message, code: err.code, status: err.status });
      } else {
        setTranscribeError({ message: "Could not transcribe recording. Please try again." });
      }
    } finally {
      recorder.setUploading(false);
    }
  };

  const handleCopy = async () => {
    if (!transcribeResult?.transcript) return;
    try {
      await navigator.clipboard.writeText(transcribeResult.transcript);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const sttAvailable = aiStatusQuery.data?.stt.available ?? true;
  const sttUnconfigured = aiStatusQuery.data?.stt.available === false;

  const langInfo = transcribeResult
    ? languageLabels[transcribeResult.language_code] ?? {
        native: transcribeResult.language_code,
        english: transcribeResult.language_code,
      }
    : null;

  return (
    <AppShell
      pageTitle="Voice Check"
      navItems={patientNavItems}
      userName={user?.full_name ?? "Patient"}
      userRole="patient"
      onSignOut={handleSignOut}
    >
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-h1 font-bold text-ink-900">Voice check</h1>
          <p className="mt-1 text-body text-ink-600">
            Test your microphone, audio levels, and speech recognition before a consultation.
          </p>
        </div>

        <Alert variant="info" title="Privacy notice">
          Your recording is checked and then discarded. It is not stored.
        </Alert>

        {sttUnconfigured && (
          <Alert variant="warning" title="AI not configured">
            Speech recognition is not configured on this server. Audio level analysis still works,
            while transcription is disabled until an AI provider key is configured.
          </Alert>
        )}

        <VoiceRecorder recorder={recorder} limitsLoading={limitsQuery.isLoading} />

        {recorder.audioBlob && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                size="lg"
                loading={recorder.status === "uploading"}
                disabled={recorder.status === "uploading"}
                onClick={() => void handleAnalyse()}
                leftIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
              >
                Analyse recording
              </Button>

              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={recorder.status === "uploading"}
                disabled={recorder.status === "uploading" || !sttAvailable}
                onClick={() => void handleTranscribe()}
                leftIcon={<Languages className="h-4 w-4" aria-hidden="true" />}
              >
                Transcribe
              </Button>
            </div>
            {sttUnconfigured && (
              <p className="text-caption text-ink-600">
                Transcribe is disabled because speech recognition is not configured on this server.
              </p>
            )}
          </div>
        )}

        {analyseError && (
          <Alert variant="danger" title="Analysis failed">
            {analyseError}
          </Alert>
        )}

        {transcribeError && (
          <Alert variant="danger" title="Transcription failed">
            <div className="space-y-2">
              <p>{transcribeError.message}</p>
              <div className="flex flex-wrap items-center gap-2">
                {transcribeError.code === "missing_preferred_language" && (
                  <Link to="/patient/profile">
                    <Button variant="secondary" size="sm">
                      Go to profile
                    </Button>
                  </Link>
                )}
                {(transcribeError.code === "ai_timeout" || transcribeError.status === 504) && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleTranscribe()}
                  >
                    Retry
                  </Button>
                )}
              </div>
            </div>
          </Alert>
        )}

        {transcribeResult && (
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-h4 font-semibold text-ink-900">Transcript</h2>
                <AIGeneratedBadge />
                {langInfo && (
                  <LanguageChip nativeName={langInfo.native} englishName={langInfo.english} />
                )}
              </div>
              {!transcribeResult.empty && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowTranslator(true)}
                    leftIcon={<Languages className="h-4 w-4" aria-hidden="true" />}
                  >
                    Translate this transcript
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleCopy()}
                    leftIcon={
                      copied ? (
                        <Check className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )
                    }
                  >
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardBody className="space-y-3">
              {transcribeResult.empty ? (
                <p className="text-body text-ink-600 italic">No speech detected</p>
              ) : (
                <p className="rounded-xl border border-ink-200 bg-ink-50/50 p-4 text-h4 leading-relaxed text-ink-900">
                  {transcribeResult.transcript}
                </p>
              )}
              <p className="text-caption text-ink-500">
                This text was produced by AI speech recognition and may contain mistakes. Your
                original recording is not stored.{" "}
                <Link to="/patient/translation-check" className="text-brand-700 hover:underline">
                  Open full translation check
                </Link>
              </p>
            </CardBody>
          </Card>
        )}

        {showTranslator && transcribeResult && !transcribeResult.empty && (
          <TranslationPanel
            translationConfigured={aiStatusQuery.data?.translation_configured ?? false}
            initialText={transcribeResult.transcript}
            initialDirection={
              (transcribeResult.language_code === "hi-IN"
                ? "hi-IN->en-IN"
                : transcribeResult.language_code === "en-IN"
                  ? "en-IN->mr-IN"
                  : "mr-IN->en-IN") as TranslationDirection
            }
          />
        )}

        {analysisResult && (
          <Card>
            <CardHeader className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-success-600" aria-hidden="true" />
              <h2 className="text-h4 font-semibold text-ink-900">Audio check result</h2>
            </CardHeader>
            <CardBody className="space-y-4">
              {analysisResult.too_quiet ? (
                <Alert variant="warning" title="Recording is too quiet">
                  Your audio level was very low ({analysisResult.mean_volume_db} dB). Try moving
                  closer to your microphone or checking your Windows input volume.
                </Alert>
              ) : (
                <Alert variant="success" title="Microphone looks good">
                  Clear audio detected ({analysisResult.mean_volume_db} dB mean volume).
                </Alert>
              )}

              <dl className="grid gap-3 sm:grid-cols-3 text-small">
                <div className="rounded-xl border border-ink-100 bg-ink-50/50 p-3">
                  <dt className="text-caption text-ink-500">Duration</dt>
                  <dd className="mt-0.5 font-semibold text-ink-900">
                    {analysisResult.duration_seconds}s
                  </dd>
                </div>
                <div className="rounded-xl border border-ink-100 bg-ink-50/50 p-3">
                  <dt className="text-caption text-ink-500">Detected format</dt>
                  <dd className="mt-0.5 font-semibold text-ink-900">
                    {analysisResult.original_format}
                  </dd>
                </div>
                <div className="rounded-xl border border-ink-100 bg-ink-50/50 p-3">
                  <dt className="text-caption text-ink-500">Normalised output</dt>
                  <dd className="mt-0.5 font-semibold text-ink-900">
                    {analysisResult.normalized.sample_rate} Hz mono WAV
                  </dd>
                </div>
              </dl>
            </CardBody>
          </Card>
        )}

        <Card>
          <CardHeader className="flex items-center gap-2">
            <Info className="h-5 w-5 text-brand-600" aria-hidden="true" />
            <h2 className="text-h4 font-semibold text-ink-900">Tips for a good recording</h2>
          </CardHeader>
          <CardBody>
            <ul className="list-disc pl-5 space-y-1.5 text-small text-ink-700">
              <li>Find a quiet spot away from fans, TV, or street noise.</li>
              <li>Hold your phone or sit about 15–30 cm from your microphone.</li>
              <li>Speak clearly at your normal pace in your preferred language.</li>
            </ul>
          </CardBody>
        </Card>

        {/* TTS developer test box */}
        <Card>
          <CardHeader>
            <h2 className="text-h4 font-semibold text-ink-900">Text-to-speech test</h2>
          </CardHeader>
          <CardBody className="space-y-4">
            {!(aiStatusQuery.data?.tts_configured) && (
              <Alert variant="warning">
                TTS is not configured on this server. Device voice or the "Audio not available" message will show.
              </Alert>
            )}
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[180px]">
                <label htmlFor="tts-lang-select" className="text-small font-medium text-ink-800 block mb-1">
                  Language
                </label>
                <select
                  id="tts-lang-select"
                  value={ttsLang}
                  onChange={(e) => setTtsLang(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-ink-300 bg-white px-3 text-small text-ink-900"
                >
                  {TTS_LANGUAGE_OPTIONS.map((o) => (
                    <option key={o.code} value={o.code}>{o.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <Input
              label="Text to speak"
              value={ttsText}
              onChange={(e) => setTtsText(e.target.value)}
              placeholder="Type something to hear it spoken…"
            />
            <ListenButton
              text={ttsText || "Hello, this is a test."}
              language={ttsLang}
              ttsConfigured={aiStatusQuery.data?.tts_configured ?? false}
              label="Speak this text"
              showPaceSelector={true}
            />
          </CardBody>
        </Card>
      </div>
    </AppShell>
  );
}
