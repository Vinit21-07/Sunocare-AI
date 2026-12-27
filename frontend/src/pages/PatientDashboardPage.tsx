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
  RefreshCw,
} from "lucide-react";
import { PatientLayout } from "../components/layout/PatientLayout";
import {
  Alert,
  ErrorState,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  Skeleton,
  ListenButton,
} from "../components/ui";
import { formatAccessCode } from "../content/intakeTranslations";
import { getPatientLanguage, getPatientLanguageName, getPatientStrings, savePatientLanguage, type PatientLanguage } from "../content/patientLanguage";
import { useAuth } from "../features/auth/AuthContext";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { type ConsultationStatus, fetchAiStatus, fetchIntakeStatus, saveIntakeDraft, translateText } from "../lib/api";
import { clearSavedRole } from "../lib/roleStorage";
import { fetchPatientReply, getPatientReplyFileUrl } from "../lib/api";

const statusBadgeVariant: Record<ConsultationStatus, BadgeVariant> = {
  draft: "neutral",
  submitted: "warning",
  reviewed: "info",
  replied: "success",
};

export function PatientDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [language, setLanguage] = useState<PatientLanguage>(() => getPatientLanguage() ?? "en-IN");
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const [languageSaveError, setLanguageSaveError] = useState(false);
  const [voiceSpeed, setVoiceSpeed] = useState(1);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [replyTranslation, setReplyTranslation] = useState<string | null>(null);
  const [replyTranslationFailed, setReplyTranslationFailed] = useState(false);
  const [replyTranslationLoading, setReplyTranslationLoading] = useState(false);
  const replyAudioRef = useRef<HTMLAudioElement>(null);
  const languageInitialized = useRef(false);
  const replyTranslationKey = useRef<string | null>(null);

  const statusQuery = useQuery({
    queryKey: ["intake", "status"],
    queryFn: fetchIntakeStatus,
    retry: 2,
    refetchInterval: 15_000,
  });

  const replyQuery = useQuery({
    queryKey: ["intake", "reply"],
    queryFn: fetchPatientReply,
    enabled: Boolean(statusQuery.data?.replied_at),
    refetchInterval: 15_000,
    retry: 2,
  });

  const aiStatusQuery = useQuery({ queryKey: ["ai", "status"], queryFn: fetchAiStatus });
  const text = getPatientStrings(language);

  useDocumentMeta({ title: `${text.dashboard.title} — SunoCare AI`, description: text.dashboard.intro });

  useEffect(() => {
    if (languageInitialized.current || !statusQuery.data) return;
    const storedLanguage = statusQuery.data.patient_language ?? getPatientLanguage() ?? "en-IN";
    setLanguage(savePatientLanguage(storedLanguage));
    languageInitialized.current = true;
  }, [statusQuery.data]);

  useEffect(() => {
    const reply = replyQuery.data;
    if (!reply?.text) {
      replyTranslationKey.current = null;
      setReplyTranslation(null);
      setReplyTranslationFailed(false);
      setReplyTranslationLoading(false);
      return;
    }
    const sourceLanguage = reply.text_language ?? statusQuery.data?.patient_language ?? language;
    const translationKey = `${reply.text}|${sourceLanguage}|${language}`;
    if (replyTranslationKey.current === translationKey && (replyTranslation || replyTranslationFailed || replyTranslationLoading)) return;
    replyTranslationKey.current = translationKey;
    const sameLanguage = sourceLanguage.split("-")[0].toLowerCase() === language.split("-")[0].toLowerCase();
    const storedMatches = reply.translated_text && reply.translated_language?.split("-")[0].toLowerCase() === language.split("-")[0].toLowerCase();
    if (storedMatches) {
      setReplyTranslation(reply.translated_text);
      setReplyTranslationFailed(false);
      setReplyTranslationLoading(false);
      return;
    }
    if (sameLanguage) {
      setReplyTranslation(null);
      setReplyTranslationFailed(false);
      setReplyTranslationLoading(false);
      return;
    }
    let active = true;
    setReplyTranslation(null);
    setReplyTranslationFailed(false);
    setReplyTranslationLoading(true);
    void translateText({ text: reply.text, source_language: sourceLanguage, target_language: language })
      .then((result) => { if (active) setReplyTranslation(result.translated_text); })
      .catch(() => { if (active) setReplyTranslationFailed(true); })
      .finally(() => { if (active) setReplyTranslationLoading(false); });
    return () => { active = false; };
  }, [language, replyQuery.data, statusQuery.data?.patient_language, replyTranslation, replyTranslationFailed, replyTranslationLoading]);

  const changeLanguage = (nextLanguage: PatientLanguage) => {
    setLanguage(savePatientLanguage(nextLanguage));
    if (statusQuery.data?.status === "draft") {
      void saveIntakeDraft({ patient_language: nextLanguage }).catch(() => setLanguageSaveError(true));
    }
  };

  const handleSwitchRole = async () => {
    clearSavedRole();
    await logout().catch(() => {});
    navigate("/", { replace: true });
  };

  const accessCode = statusQuery.data?.access_code ?? user?.access_code ?? null;
  const formattedCode = accessCode ? formatAccessCode(accessCode) : null;
  const langCode = language;
  const ttsLanguages = aiStatusQuery.data?.tts.languages ?? [];
  const reply = replyQuery.data;
  const replySpeechLanguage = replyTranslation ? langCode : reply?.text_language ?? statusQuery.data?.patient_language ?? langCode;
  const replyVoice = reply?.files.find((file) => file.kind === "rx_voice");
  useEffect(() => {
    if (replyAudioRef.current) replyAudioRef.current.playbackRate = voiceSpeed;
  }, [replyVoice?.id, voiceSpeed]);
  const adviceLabels: Record<string, string> = {
    ...text.dashboard.adviceLevels,
    visit_within_2_3_days: text.dashboard.adviceLevels.within_2_3_days,
    not_selected: text.common.notStated,
  };
  const lastSubmission = statusQuery.data?.submitted_at
    ? new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(statusQuery.data.submitted_at))
    : null;

  const handleCopyCode = async () => {
    if (!formattedCode) return;
    setCopyError(false);
    try {
      if (!navigator.clipboard) throw new Error("clipboard unavailable");
      await navigator.clipboard.writeText(formattedCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError(true);
    }
  };

  return (
    <PatientLayout language={language} onLanguageChange={changeLanguage}>
      <div className="space-y-6">
        {statusQuery.isError && <ErrorState title={text.dashboard.statusErrorTitle} message={text.dashboard.statusError} retryLabel={text.dashboard.retry} onRetry={() => void statusQuery.refetch()} />}
        {statusQuery.isFetching && !statusQuery.isLoading && <p role="status" className="text-sm text-slate-600">{text.common.loading}</p>}
        {replyQuery.isError && <ErrorState title={text.dashboard.replyErrorTitle} message={text.dashboard.replyError} retryLabel={text.dashboard.retry} onRetry={() => void replyQuery.refetch()} />}
        {copyError && <Alert variant="warning">{text.dashboard.copyError}</Alert>}
        {languageSaveError && <Alert variant="warning">{text.dashboard.statusError}</Alert>}

        {reply && (reply.text || reply.files.length > 0) && (
          <Card className="border-brand-200">
            <CardBody className="space-y-4">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-brand-700" aria-hidden="true" />
                <h2 className="text-lg font-bold">{text.dashboard.yourReply}</h2>
                {statusQuery.data?.reply_unseen && <span className="h-2.5 w-2.5 rounded-full bg-rose-600" aria-label={text.dashboard.newReply} />}
              </div>
              {reply.advice_level && <p className="rounded-xl bg-sky-50 p-3 font-semibold text-sky-900">{adviceLabels[reply.advice_level] ?? text.common.notStated}</p>}
              {replyTranslationLoading && <p role="status" className="text-sm text-slate-600">{text.wizard.translationLoading}</p>}
              {replyTranslation && <div className="space-y-2 rounded-xl bg-slate-50 p-3"><Badge variant="info">{text.dashboard.aiTranslation}</Badge><p className="whitespace-pre-wrap">{replyTranslation}</p><p className="text-xs text-slate-500">{text.wizard.translationNote}</p></div>}
              {replyTranslationFailed && reply.text && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm">{text.dashboard.translationUnavailable}</p>}
              {reply.text && <p className="whitespace-pre-wrap rounded-xl border border-slate-200 p-3 text-sm"><strong>{text.dashboard.originalReply} ({reply.text_language ? getPatientLanguageName(reply.text_language, language) : text.dashboard.languageNotStated}):</strong> {reply.text}</p>}
              {(replyTranslation || reply.text) && <ListenButton text={replyTranslation || reply.text || ""} language={replyTranslation ? langCode : reply.text_language ?? statusQuery.data?.patient_language ?? langCode} uiLanguage={langCode} ttsConfigured={Boolean(aiStatusQuery.data?.tts_configured && ttsLanguages.includes(replySpeechLanguage))} label={text.dashboard.listenReply} />}
              {replyVoice && (
                <div className="space-y-2">
                  <button type="button" className="min-h-14 w-full rounded-xl bg-sky-700 px-5 text-lg font-bold text-white" onClick={() => {
                    if (replyAudioRef.current?.paused) void replyAudioRef.current.play();
                    else replyAudioRef.current?.pause();
                  }}>
                    {voicePlaying ? <Pause className="mr-2 inline h-5 w-5" /> : <Play className="mr-2 inline h-5 w-5" />}
                    {voicePlaying ? text.dashboard.pauseVoice : text.dashboard.playVoice}
                  </button>
                  <audio ref={replyAudioRef} preload="none" className="hidden" src={getPatientReplyFileUrl(replyVoice.id)} onPlay={() => setVoicePlaying(true)} onPause={() => setVoicePlaying(false)} onEnded={() => setVoicePlaying(false)} />
                  <label className="flex items-center gap-2 text-sm">{text.dashboard.playbackSpeed}
                    <select value={voiceSpeed} onChange={(event) => setVoiceSpeed(Number(event.target.value))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3"><option value={0.75}>{text.dashboard.slow}</option><option value={1}>{text.dashboard.normal}</option></select>
                  </label>
                </div>
              )}
              {reply.files.filter((file) => file.kind === "rx_image").map((file) => (
                <a key={file.id} href={getPatientReplyFileUrl(file.id)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 font-semibold text-sky-800">
                  {file.mime === "application/pdf" ? text.dashboard.openPdf : text.dashboard.openImage}
                </a>
              ))}
              {reply.followup_text && <p className="text-sm">{text.dashboard.followup}: {reply.followup_text}</p>}
              <p className="rounded-xl border border-slate-200 p-3 text-sm">{text.dashboard.replyNotice}</p>
              <Link to="/track" className="font-semibold text-brand-700 underline">{text.dashboard.fullReply}</Link>
            </CardBody>
          </Card>
        )}

        {/* Primary Action Hero Card */}
        <div className="rounded-3xl bg-gradient-to-r from-brand-700 via-brand-600 to-accent-600 p-6 sm:p-8 text-white shadow-lg">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2 max-w-xl">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">{getPatientLanguageName(langCode, language)}</Badge>
                <Badge variant="neutral">{text.dashboard.noLogin}</Badge>
              </div>
              <h1 className="font-display text-h1 font-extrabold text-white">
                {text.dashboard.headline}
              </h1>
              <p className="text-body text-brand-50">
                {text.dashboard.intro}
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
                {text.dashboard.describeProblem}
              </Button>
            </Link>
          </div>
        </div>

        {/* Access code + Check doctor's reply */}
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <h2 className="text-h4 font-semibold text-ink-900">{text.dashboard.accessCode}</h2>
            </CardHeader>
            <CardBody className="space-y-4">
              {statusQuery.isLoading ? (
                <Skeleton variant="rectangular" className="h-16 rounded-xl" />
              ) : formattedCode ? (
                <>
                  <p className="text-small text-ink-600">
                    {text.dashboard.saveCode}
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
                      {copied ? text.dashboard.copied : text.dashboard.copy}
                    </Button>
                  </div>
                </>
              ) : (
                <p className="text-small text-ink-600">
                  {text.dashboard.codeAfterStart}
                </p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader className="flex items-center justify-between gap-2">
              <h2 className="text-h4 font-semibold text-ink-900">{text.dashboard.checkDoctorReply}</h2>
              <MessageSquare className="h-5 w-5 text-brand-600" aria-hidden="true" />
            </CardHeader>
            <CardBody className="space-y-4">
              {statusQuery.isLoading ? (
                <Skeleton variant="rectangular" className="h-24 rounded-xl" />
              ) : statusQuery.data?.id && statusQuery.data.status ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-small font-medium text-ink-700">{text.dashboard.lastSubmission}{lastSubmission ? `: ${lastSubmission}` : ""}</span>
                    <Badge variant={statusBadgeVariant[statusQuery.data.status]}>
                      {text.dashboard.status[statusQuery.data.status]}
                    </Badge>
                  </div>
                  {(statusQuery.data.questions?.some((q) => !q.answer_text) ?? false) && (
                    <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-small font-semibold text-amber-900">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-600 shrink-0" aria-hidden="true" />
                      <span>{text.dashboard.doctorQuestion}</span>
                    </div>
                  )}
                  {statusQuery.data.doctor_reply_text && (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-small text-ink-900">
                      {replyTranslationLoading ? text.dashboard.translationLoading : null}
                      {replyTranslation && <><Badge variant="info">{text.wizard.translationLabel}</Badge><p className="mt-2 whitespace-pre-wrap">{replyTranslation}</p><p className="mt-1 text-xs text-slate-600">{text.wizard.translationNote}</p></>}
                      {replyTranslationFailed && <p className="mb-2">{text.dashboard.translationUnavailable}</p>}
                      <p className="whitespace-pre-wrap">{statusQuery.data.doctor_reply_text}</p>
                    </div>
                  )}
                  <Link to="/track" className="inline-block">
                    <Button variant="primary" size="md">
                      {text.dashboard.openTracker}
                    </Button>
                  </Link>
                </div>
              ) : (
                <EmptyState
                  icon={<Clock className="h-6 w-6" aria-hidden="true" />}
                  title={text.dashboard.noConsultation}
                  description={text.dashboard.emptyDescription}
                  action={
                    <Link to="/track">
                      <Button variant="secondary" size="sm">
                        {text.dashboard.enterCode}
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
            <span>{text.dashboard.switchRole}</span>
          </button>
        </div>
      </div>
    </PatientLayout>
  );
}
