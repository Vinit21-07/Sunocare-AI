import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  MessageSquare,
  Mic,
  Pause,
  Play,
  PhoneCall,
  RefreshCw,
} from "lucide-react";
import { AppShell } from "../components/layout";
import {
  Alert,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  LanguageChip,
  Skeleton,
  AIGeneratedBadge,
  ListenButton,
} from "../components/ui";
import { patientNavItems } from "../config/navigation";
import { formatAccessCode } from "../content/intakeTranslations";
import { useAuth } from "../features/auth/AuthContext";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { type ConsultationStatus, fetchAiStatus, fetchIntakeStatus } from "../lib/api";
import { clearSavedRole } from "../lib/roleStorage";
import { fetchPatientReply, getPatientReplyFileUrl } from "../lib/api";

const statusBadgeVariant: Record<ConsultationStatus, BadgeVariant> = {
  draft: "neutral",
  submitted: "warning",
  reviewed: "info",
  replied: "success",
};

const statusLabel: Record<ConsultationStatus, string> = {
  draft: "Draft",
  submitted: "Sent — awaiting doctor",
  reviewed: "Seen by doctor",
  replied: "Doctor replied",
};

const langLabels: Record<string, { native: string; english: string }> = {
  "mr-IN": { native: "मराठी", english: "Marathi" },
  "hi-IN": { native: "हिन्दी", english: "Hindi" },
  "en-IN": { native: "English", english: "English" },
};

export function PatientDashboardPage() {
  useDocumentMeta({
    title: "Patient Home — SunoCare AI",
    description: "Describe your problem or check your doctor's reply without signing in.",
  });

  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [voiceSpeed, setVoiceSpeed] = useState(1);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const replyAudioRef = useRef<HTMLAudioElement>(null);

  const statusQuery = useQuery({
    queryKey: ["intake", "status"],
    queryFn: fetchIntakeStatus,
    retry: false,
    refetchInterval: 15_000,
  });

  const replyQuery = useQuery({
    queryKey: ["intake", "reply"],
    queryFn: fetchPatientReply,
    enabled: Boolean(statusQuery.data?.replied_at),
    refetchInterval: 15_000,
    retry: false,
  });

  const aiStatusQuery = useQuery({ queryKey: ["ai", "status"], queryFn: fetchAiStatus });

  const handleSwitchRole = async () => {
    clearSavedRole();
    await logout().catch(() => {});
    navigate("/", { replace: true });
  };

  const accessCode = statusQuery.data?.access_code ?? user?.access_code ?? null;
  const formattedCode = accessCode ? formatAccessCode(accessCode) : null;
  const langCode = statusQuery.data?.patient_language ?? "en-IN";
  const langMeta = langLabels[langCode] ?? { native: langCode, english: langCode };
  const reply = replyQuery.data;
  const replyVoice = reply?.files.find((file) => file.kind === "rx_voice");
  useEffect(() => {
    if (replyAudioRef.current) replyAudioRef.current.playbackRate = voiceSpeed;
  }, [replyVoice?.id, voiceSpeed]);
  const adviceLabels: Record<string, string> = {
    come_now: "Come in today",
    within_2_3_days: "Visit within 2–3 days",
    visit_within_2_3_days: "Visit within 2–3 days",
    routine: "Routine follow-up",
    emergency_go_now: "Go to emergency / hospital now",
    not_selected: "Not stated",
  };

  const handleCopyCode = async () => {
    if (!formattedCode) return;
    await navigator.clipboard?.writeText(formattedCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <AppShell
      pageTitle="Patient Home"
      navItems={patientNavItems}
      userName="Guest Patient"
      userRole="patient"
      onSignOut={handleSwitchRole}
    >
      <div className="space-y-6">
        {/* Emergency strip */}
        <Alert variant="warning">
          <div className="flex flex-wrap items-center gap-2">
            <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="font-semibold">Emergency? Call 112 now.</span>
            <span>SunoCare AI helps you communicate and does not diagnose or prescribe.</span>
          </div>
        </Alert>

        {reply && (reply.text || reply.files.length > 0) && (
          <Card className="border-brand-200">
            <CardBody className="space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-brand-700" aria-hidden="true" />
                <h2 className="text-lg font-bold">Your doctor&apos;s reply</h2>
                {statusQuery.data?.reply_unseen && <span className="h-2.5 w-2.5 rounded-full bg-rose-600" aria-label="New reply" />}
              </div>
              {reply.advice_level && <p className="rounded-xl bg-sky-50 p-3 font-semibold text-sky-900">{adviceLabels[reply.advice_level] ?? "Not stated"}</p>}
              {reply.translated_text && <div className="space-y-2 rounded-xl bg-slate-50 p-3"><AIGeneratedBadge /><p className="whitespace-pre-wrap">{reply.translated_text}</p></div>}
              {!reply.translated_text && reply.text && <p className="whitespace-pre-wrap rounded-xl bg-slate-50 p-3">{reply.text}</p>}
              {reply.translated_text && reply.text && <p className="whitespace-pre-wrap text-sm text-slate-600">Doctor&apos;s original ({reply.text_language || "language not stated"}): {reply.text}</p>}
              {(reply.translated_text || reply.text) && <ListenButton text={reply.translated_text || reply.text || ""} language={reply.translated_language || langCode} ttsConfigured={Boolean(aiStatusQuery.data?.tts_configured)} label="Listen to doctor's reply" />}
              {replyVoice && (
                <div className="space-y-2">
                  <button type="button" className="min-h-14 w-full rounded-xl bg-sky-700 px-5 text-lg font-bold text-white" onClick={() => {
                    if (replyAudioRef.current?.paused) void replyAudioRef.current.play();
                    else replyAudioRef.current?.pause();
                  }}>
                    {voicePlaying ? <Pause className="mr-2 inline h-5 w-5" /> : <Play className="mr-2 inline h-5 w-5" />}
                    {voicePlaying ? "Pause doctor's voice" : "Play doctor's voice"}
                  </button>
                  <audio ref={replyAudioRef} controls preload="none" className="w-full" src={getPatientReplyFileUrl(replyVoice.id)} onPlay={() => setVoicePlaying(true)} onPause={() => setVoicePlaying(false)} onEnded={() => setVoicePlaying(false)} />
                  <label className="flex items-center gap-2 text-sm">Playback speed
                    <select value={voiceSpeed} onChange={(event) => setVoiceSpeed(Number(event.target.value))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3"><option value={0.75}>Slow</option><option value={1}>Normal</option></select>
                  </label>
                </div>
              )}
              {reply.files.filter((file) => file.kind === "rx_image").map((file) => (
                <a key={file.id} href={getPatientReplyFileUrl(file.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 font-semibold text-sky-800">
                  {file.mime === "application/pdf" ? "Open prescription PDF" : "Open prescription image"}
                </a>
              ))}
              {reply.followup_text && <p className="text-sm">Follow-up: {reply.followup_text}</p>}
              <p className="rounded-xl border border-slate-200 p-3 text-sm">Advice written by your doctor. This app does not create or check medicines.</p>
              <Link to="/track" className="font-semibold text-brand-700 underline">Open full reply, view images, and print</Link>
            </CardBody>
          </Card>
        )}

        {/* Primary Action Hero Card */}
        <div className="rounded-3xl bg-gradient-to-r from-brand-700 via-brand-600 to-accent-600 p-6 sm:p-8 text-white shadow-lg">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 max-w-xl">
              <div className="flex flex-wrap items-center gap-2">
                <LanguageChip nativeName={langMeta.native} englishName={langMeta.english} />
                <Badge variant="neutral">No login required</Badge>
              </div>
              <h1 className="font-display text-h1 font-extrabold text-white">
                How can we help today?
              </h1>
              <p className="text-body text-brand-50">
                Speak in your own language or tap where it hurts. Your doctor will review it and
                reply here.
              </p>
            </div>
            <Link to="/start" className="shrink-0">
              <Button
                variant="secondary"
                size="lg"
                className="min-h-[56px] w-full sm:w-auto rounded-full px-6 text-body font-bold"
                leftIcon={<Mic className="h-5 w-5" aria-hidden="true" />}
                rightIcon={<ArrowRight className="h-5 w-5" aria-hidden="true" />}
              >
                Describe your problem
              </Button>
            </Link>
          </div>
        </div>

        {/* Access code + Check doctor's reply */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="text-h4 font-semibold text-ink-900">Your access code</h2>
            </CardHeader>
            <CardBody className="space-y-4">
              {statusQuery.isLoading ? (
                <Skeleton variant="rectangular" className="h-16 rounded-xl" />
              ) : formattedCode ? (
                <>
                  <p className="text-small text-ink-600">
                    Save this 8-character code to check your doctor&apos;s reply on any phone.
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
                    <span className="font-mono text-h2 font-extrabold tracking-widest text-brand-800">
                      {formattedCode}
                    </span>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => void handleCopyCode()}
                      leftIcon={
                        copied ? (
                          <Check className="h-4 w-4 text-success-600" aria-hidden="true" />
                        ) : (
                          <Copy className="h-4 w-4" aria-hidden="true" />
                        )
                      }
                    >
                      {copied ? "Copied" : "Copy"}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-small text-ink-600">
                  Your 8-character code will appear here once you start describing your problem.
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between gap-2">
              <h2 className="text-h4 font-semibold text-ink-900">Check doctor&apos;s reply</h2>
              <MessageSquare className="h-5 w-5 text-brand-600" aria-hidden="true" />
            </CardHeader>
            <CardBody className="space-y-4">
              {statusQuery.isLoading ? (
                <Skeleton variant="rectangular" className="h-24 rounded-xl" />
              ) : statusQuery.data?.id && statusQuery.data.status ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-small font-medium text-ink-700">Last submission</span>
                    <Badge variant={statusBadgeVariant[statusQuery.data.status]}>
                      {statusLabel[statusQuery.data.status]}
                    </Badge>
                  </div>
                  {(statusQuery.data.questions?.some((q) => !q.answer_text) ?? false) && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-small font-semibold text-amber-900">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-600 shrink-0" aria-hidden="true" />
                      <span>The doctor asked you a question</span>
                    </div>
                  )}
                  {statusQuery.data.doctor_reply_text && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-small text-ink-900">
                      {statusQuery.data.doctor_reply_translated ?? statusQuery.data.doctor_reply_text}
                    </div>
                  )}
                  <Link to="/track" className="inline-block">
                    <Button variant="primary" size="md">
                      Open reply tracker
                    </Button>
                  </Link>
                </div>
              ) : (
                <EmptyState
                  icon={<Clock className="h-6 w-6" aria-hidden="true" />}
                  title="No consultation sent yet"
                  description="Tap Describe your problem above, or enter an existing code."
                  action={
                    <Link to="/track">
                      <Button variant="secondary" size="sm">
                        Enter an access code
                      </Button>
                    </Link>
                  }
                />
              )}
            </CardBody>
          </Card>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => void handleSwitchRole()}
            className="inline-flex items-center gap-1.5 text-caption font-medium text-ink-500 hover:text-brand-700 hover:underline cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Switch role</span>
          </button>
        </div>
      </div>
    </AppShell>
  );
}
