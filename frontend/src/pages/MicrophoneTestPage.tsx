import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CheckCircle2, Info, ShieldCheck } from "lucide-react";
import { AppShell } from "../components/layout";
import { Alert, Button, Card, CardBody, CardHeader } from "../components/ui";
import { patientNavItems } from "../config/navigation";
import { useAudioRecorder } from "../features/audio/useAudioRecorder";
import { VoiceRecorder } from "../features/audio/VoiceRecorder";
import { useAuth } from "../features/auth/AuthContext";
import { ApiError, type AudioCheckResponse, checkAudio } from "../lib/api";

export function MicrophoneTestPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const recorder = useAudioRecorder();

  const [analysisResult, setAnalysisResult] = useState<AudioCheckResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const handleAnalyse = async () => {
    if (!recorder.audioBlob) return;
    setUploadError(null);
    setAnalysisResult(null);
    recorder.setUploading(true);

    try {
      const ext = recorder.mimeType?.includes("mp4")
        ? "m4a"
        : recorder.mimeType?.includes("ogg")
          ? "ogg"
          : "webm";
      const result = await checkAudio(recorder.audioBlob, `mic-check.${ext}`);
      setAnalysisResult(result);
    } catch (err) {
      if (err instanceof ApiError) {
        setUploadError(err.message);
      } else {
        setUploadError("Could not analyse recording. Please try again.");
      }
    } finally {
      recorder.setUploading(false);
    }
  };

  return (
    <AppShell
      pageTitle="Microphone Check"
      navItems={patientNavItems}
      userName={user?.full_name ?? "Patient"}
      userRole="patient"
      onSignOut={handleSignOut}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-h1 font-bold text-ink-900">Microphone check</h1>
          <p className="mt-1 text-body text-ink-600">
            Test your microphone and audio levels before starting a voice consultation.
          </p>
        </div>

        <Alert variant="info" title="Privacy notice">
          Your recording is checked and then discarded. It is not stored.
        </Alert>

        <VoiceRecorder recorder={recorder} />

        {recorder.audioBlob && (
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              loading={recorder.status === "uploading"}
              onClick={() => void handleAnalyse()}
              leftIcon={<ShieldCheck className="h-4 w-4" aria-hidden="true" />}
            >
              Analyse recording
            </Button>
          </div>
        )}

        {uploadError && (
          <Alert variant="danger" title="Analysis failed">
            {uploadError}
          </Alert>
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
      </div>
    </AppShell>
  );
}
