import { type FormEvent, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock, Download, HelpCircle, Pause, Play, Printer, Send, Stethoscope, ZoomIn, ZoomOut } from "lucide-react";
import { PatientLayout } from "../components/layout/PatientLayout";
import { Alert, Badge, Button, Card, CardBody, ErrorState, Input, ListenButton, Modal } from "../components/ui";
import { formatAccessCode } from "../content/intakeTranslations";
import { getPatientLanguage, getPatientLanguageName, getPatientStrings, savePatientLanguage, type PatientLanguage } from "../content/patientLanguage";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { DictationButton } from "../features/audio/DictationButton";
import { answerIntakeQuestion, fetchAiStatus, fetchPatientReply, fetchPatientReplyFile, fetchIntakeStatus, resumeGuestSession, translateText } from "../lib/api";

function QuestionAnswerInput({
  value,
  language,
  labels,
  onChange,
}: {
  value: string;
  language: string;
  labels: ReturnType<typeof getPatientStrings>["track"];
  onChange: (value: string) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <Input ref={field} label={labels.yourAnswer} value={value} onChange={(event) => onChange(event.target.value)} placeholder={labels.answerPlaceholder} />
      <DictationButton field={field} language={language} value={value} onChange={onChange} />
    </div>
  );
}

export function TrackReplyPage() {
  const queryClient = useQueryClient();
  const [language, setLanguage] = useState<PatientLanguage>(() => getPatientLanguage() ?? "en-IN");
  const [codeInput, setCodeInput] = useState("");
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [isResuming, setIsResuming] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [patientVoiceUrl, setPatientVoiceUrl] = useState<string | null>(null);
  const [activeImage, setActiveImage] = useState<{ id: string; mime: string; name: string } | null>(null);
  const [activeImageUrl, setActiveImageUrl] = useState<string | null>(null);
  const [imageZoom, setImageZoom] = useState(1);
  const [imageError, setImageError] = useState<string | null>(null);
  const [voiceSpeed, setVoiceSpeed] = useState(1);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [translatedReply, setTranslatedReply] = useState<string | null>(null);
  const [translationFailed, setTranslationFailed] = useState(false);
  const [translationLoading, setTranslationLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const languageInitialized = useRef(false);
  const translationKeyRef = useRef<string | null>(null);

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

  const aiStatusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: fetchAiStatus,
  });

  const text = getPatientStrings(language);
  useDocumentMeta({ title: `${text.track.title} — SunoCare AI`, description: text.track.description });

  const answerMutation = useMutation({
    mutationFn: ({ qid, text }: { qid: string; text: string }) => answerIntakeQuestion(qid, text),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["intake", "status"] });
    },
  });

  const handleResume = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!codeInput.trim() || isResuming) return;
    setResumeError(null);
    setIsResuming(true);
    try {
      await resumeGuestSession(codeInput.trim());
      await queryClient.invalidateQueries({ queryKey: ["intake", "status"] });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
    } catch (err) {
      setResumeError(text.track.codeNotFound);
    } finally {
      setIsResuming(false);
    }
  };

  const data = statusQuery.data;
  const hasConsultation = Boolean(data?.id);
  const isSent = Boolean(data?.submitted_at);
  const isSeen = Boolean(data?.claimed_at || data?.status === "reviewed" || data?.status === "replied");
  const isReplied = Boolean(data?.replied_at || data?.status === "replied");
  const replyFiles = replyQuery.data?.files ?? [];
  const doctorVoice = replyFiles.find((file) => file.kind === "rx_voice");
  const replyImages = replyFiles.filter((file) => file.kind === "rx_image");
  const questions = data?.questions ?? [];
  const unansweredCount = questions.filter((q) => !q.answer_text).length;
  const ttsLanguages = aiStatusQuery.data?.tts.languages ?? [];
  const ttsConfigured = Boolean(aiStatusQuery.data?.tts_configured && ttsLanguages.includes(language));

  useEffect(() => {
    if (languageInitialized.current || !data) return;
    setLanguage(savePatientLanguage(data.patient_language ?? getPatientLanguage() ?? "en-IN"));
    languageInitialized.current = true;
  }, [data]);

  const changeLanguage = (nextLanguage: PatientLanguage) => {
    setLanguage(savePatientLanguage(nextLanguage));
  };

  useEffect(() => {
    const original = replyQuery.data?.text ?? data?.doctor_reply_text ?? null;
    if (!original) {
      translationKeyRef.current = null;
      setTranslatedReply(null);
      setTranslationFailed(false);
      setTranslationLoading(false);
      return;
    }
    const sourceLanguage = replyQuery.data?.text_language ?? data?.doctor_reply_source_lang ?? data?.patient_language ?? language;
    const translationKey = `${original}|${sourceLanguage}|${language}`;
    if (translationKeyRef.current === translationKey && (translatedReply || translationFailed || translationLoading)) return;
    translationKeyRef.current = translationKey;
    const savedTranslation = replyQuery.data?.translated_text ?? data?.doctor_reply_translated ?? null;
    const savedTarget = replyQuery.data?.translated_language ?? data?.doctor_reply_lang ?? data?.patient_language ?? "";
    if (savedTranslation && savedTarget.split("-")[0].toLowerCase() === language.split("-")[0].toLowerCase()) {
      setTranslatedReply(savedTranslation);
      setTranslationFailed(false);
      setTranslationLoading(false);
      return;
    }
    if (sourceLanguage.split("-")[0].toLowerCase() === language.split("-")[0].toLowerCase()) {
      setTranslatedReply(null);
      setTranslationFailed(false);
      setTranslationLoading(false);
      return;
    }
    let active = true;
    setTranslatedReply(null);
    setTranslationFailed(false);
    setTranslationLoading(true);
    void translateText({ text: original, source_language: sourceLanguage, target_language: language })
      .then((result) => { if (active) setTranslatedReply(result.translated_text); })
      .catch(() => { if (active) setTranslationFailed(true); })
      .finally(() => { if (active) setTranslationLoading(false); });
    return () => { active = false; };
  }, [data?.doctor_reply_source_lang, data?.doctor_reply_text, data?.doctor_reply_translated, data?.doctor_reply_lang, data?.patient_language, language, replyQuery.data, translatedReply, translationFailed, translationLoading]);

  useEffect(() => {
    const file = doctorVoice;
    if (!file) {
      setPatientVoiceUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void fetchPatientReplyFile(file.id).then((blob) => {
      objectUrl = URL.createObjectURL(blob);
      if (cancelled) URL.revokeObjectURL(objectUrl);
      else setPatientVoiceUrl(objectUrl);
    }).catch(() => setImageError(text.track.fileError));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doctorVoice?.id, text.track.fileError]);

  useEffect(() => {
    if (replyQuery.data?.replied_at) {
      void queryClient.invalidateQueries({ queryKey: ["intake", "status"] });
    }
  }, [queryClient, replyQuery.data?.replied_at]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = voiceSpeed;
  }, [voiceSpeed, patientVoiceUrl]);

  useEffect(() => () => {
    if (activeImageUrl) URL.revokeObjectURL(activeImageUrl);
  }, [activeImageUrl]);

  const openReplyImage = async (file: (typeof replyImages)[number]) => {
    setImageError(null);
    try {
      const blob = await fetchPatientReplyFile(file.id);
      const url = URL.createObjectURL(blob);
      setActiveImageUrl((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return url;
      });
      setActiveImage({ id: file.id, mime: file.mime, name: file.filename_safe });
      setImageZoom(1);
    } catch {
      setImageError(text.track.fileError);
    }
  };

  const closeReplyImage = () => {
    setActiveImage(null);
    setActiveImageUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return null;
    });
  };

  const adviceText =
    data?.doctor_advice_level && data.doctor_advice_level !== "not_selected"
      ? text.dashboard.adviceLevels[data.doctor_advice_level] ?? text.common.notStated
      : null;

  return (
    <PatientLayout language={language} onLanguageChange={changeLanguage}>
      <div className="mx-auto max-w-3xl space-y-8">
        <div className="space-y-2">
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            {text.track.title}
          </h1>
          <p className="text-body text-ink-600">
            {text.track.description}
          </p>
        </div>

        {statusQuery.isError && <ErrorState title={text.dashboard.statusErrorTitle} message={text.track.statusError} retryLabel={text.dashboard.retry} onRetry={() => void statusQuery.refetch()} />}
        {statusQuery.isFetching && !statusQuery.isLoading && <p role="status" className="text-sm text-slate-600">{text.common.loading}</p>}

        <Card className="print:hidden">
          <CardBody>
            <form onSubmit={(e) => void handleResume(e)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label={text.track.accessCode}
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder={text.track.codePlaceholder}
                />
              </div>
              <Button type="submit" variant="primary" size="lg" loading={isResuming}>
                {text.track.checkStatus}
              </Button>
            </form>
            {resumeError && (
              <Alert variant="danger" className="mt-4">
                {resumeError}
              </Alert>
            )}
          </CardBody>
        </Card>

        {hasConsultation && data && (
          <Card>
            <CardBody className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-caption font-semibold uppercase text-ink-500">{text.track.accessCode}</p>
                  <p className="font-mono text-h3 font-bold text-brand-700">
                    {formatAccessCode(data.access_code)}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => window.print()}
                  leftIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
                  className="print:hidden"
                >
                  {text.track.print}
                </Button>
              </div>

              {/* Status Timeline */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/50 p-3">
                  <CheckCircle2
                    className={isSent ? "h-5 w-5 text-success-600" : "h-5 w-5 text-ink-300"}
                    aria-hidden="true"
                  />
                  <span className="text-small font-semibold text-ink-900">{text.track.sent}</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/50 p-3">
                  <Stethoscope
                    className={isSeen ? "h-5 w-5 text-brand-600" : "h-5 w-5 text-ink-300"}
                    aria-hidden="true"
                  />
                  <span className="text-small font-semibold text-ink-900">{text.track.seen}</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/50 p-3">
                  <Clock
                    className={isReplied ? "h-5 w-5 text-success-600" : "h-5 w-5 text-ink-300"}
                    aria-hidden="true"
                  />
                  <span className="text-small font-semibold text-ink-900">{text.track.replyReady}</span>
                  {data?.reply_unseen && <span className="h-2.5 w-2.5 rounded-full bg-rose-600" aria-label={text.track.newReply} />}
                </div>
              </div>

              {/* Doctor Follow-up Questions */}
              {questions.length > 0 && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-4">
                  <div className="flex items-center gap-2">
                    {unansweredCount > 0 && (
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-600" aria-hidden="true" />
                    )}
                    <HelpCircle className="h-5 w-5 text-amber-700" aria-hidden="true" />
                    <p className="text-small font-bold text-amber-900">
                      {text.track.doctorQuestion}
                    </p>
                  </div>

                  {questions.map((q) => (
                    <div key={q.id} className="rounded-xl bg-white p-3.5 border border-ink-200 space-y-2">
                      <p className="text-small font-semibold text-ink-900">{q.question_text}</p>
                      <ListenButton
                        text={q.question_text}
                        language={replyQuery.data?.text_language ?? data.patient_language ?? language}
                        uiLanguage={language}
                        ttsConfigured={ttsConfigured}
                        label={text.track.listenQuestion}
                        showPaceSelector={false}
                      />
                      {q.answer_text ? (
                        <p className="text-small text-ink-700">{text.track.yourAnswer}: {q.answer_text}</p>
                      ) : (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                          <div className="flex-1">
                            <QuestionAnswerInput
                              value={answers[q.id] ?? ""}
                              language={language}
                              labels={text.track}
                              onChange={(value) => setAnswers({ ...answers, [q.id]: value })}
                            />
                          </div>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            loading={answerMutation.isPending}
                            disabled={!(answers[q.id] ?? "").trim()}
                            onClick={() =>
                              answerMutation.mutate({ qid: q.id, text: (answers[q.id] ?? "").trim() })
                            }
                            leftIcon={<Send className="h-4 w-4" />}
                          >
                            {text.track.send}
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                  {answerMutation.isError && <Alert variant="warning">{text.track.answerError}</Alert>}
                </div>
              )}

              {/* Doctor Reply */}
              {isReplied && (data.doctor_reply_text || replyFiles.length > 0) ? (
                <div className="space-y-4">
                  {adviceText && (
                    <Badge variant="info" className="text-small px-3 py-1">
                      {adviceText}
                    </Badge>
                  )}

                  {translationLoading && <p role="status" className="text-sm text-slate-600">{text.track.translationLoading}</p>}
                  {translatedReply && (
                    <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                      <span className="text-caption font-semibold uppercase text-brand-800">{text.track.yourLanguage}</span>
                      <Badge variant="info">AI translation · {text.wizard.translationLabel}</Badge>
                    </div>
                    <p className="text-body text-ink-900 whitespace-pre-wrap">
                      {translatedReply}
                    </p>
                    <p className="text-xs text-slate-600">{text.wizard.translationNote}</p>
                  </div>
                )}
                {translationFailed && (replyQuery.data?.text ?? data.doctor_reply_text) && <Alert variant="warning">{text.track.translationFallback}</Alert>}

                <div className="rounded-2xl border border-ink-200 bg-white p-4 space-y-1">
                  <span className="text-caption font-semibold uppercase text-ink-500">
                    {text.track.originalWords} ({(replyQuery.data?.text_language ?? data.doctor_reply_source_lang) ? getPatientLanguageName(replyQuery.data?.text_language ?? data.doctor_reply_source_lang, language) : text.track.sourceLanguageUnknown})
                  </span>
                  <p className="text-body text-ink-900 whitespace-pre-wrap">
                    {replyQuery.data?.text ?? data.doctor_reply_text ?? text.track.noTextReply}
                  </p>
                  {(replyQuery.data?.followup_text ?? data.doctor_followup_text) && (
                    <p className="pt-2 text-small text-ink-700">
                      {text.track.followup}: {replyQuery.data?.followup_text ?? data.doctor_followup_text}
                      </p>
                    )}
                  </div>

                  {(translatedReply ?? replyQuery.data?.text ?? data.doctor_reply_text) && (
                    <ListenButton
                      text={translatedReply ?? replyQuery.data?.text ?? data.doctor_reply_text ?? ""}
                      language={translatedReply ? language : replyQuery.data?.text_language ?? data.doctor_reply_source_lang ?? data.patient_language ?? language}
                      uiLanguage={language}
                      ttsConfigured={ttsConfigured}
                      label={text.track.listenReply}
                      showPaceSelector
                    />
                  )}

                  {doctorVoice && (
                    <section className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                      <h3 className="font-semibold text-slate-900">{text.track.doctorVoice}</h3>
                      {patientVoiceUrl ? (
                        <>
                          <button type="button" className="min-h-14 w-full rounded-xl bg-sky-700 px-5 text-lg font-bold text-white" onClick={() => {
                            if (audioRef.current?.paused) void audioRef.current.play();
                            else audioRef.current?.pause();
                          }}>
                            {voicePlaying ? <Pause className="mr-2 inline h-5 w-5" /> : <Play className="mr-2 inline h-5 w-5" />}
                            {voicePlaying ? text.track.pauseVoice : text.track.playVoice}
                          </button>
                          <audio ref={audioRef} src={patientVoiceUrl} preload="none" className="hidden" onPlay={() => setVoicePlaying(true)} onPause={() => setVoicePlaying(false)} onEnded={() => setVoicePlaying(false)} />
                          <label className="flex items-center gap-2 text-sm">{text.track.playbackSpeed}
                            <select value={voiceSpeed} onChange={(event) => setVoiceSpeed(Number(event.target.value))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3">
                              <option value={0.75}>{text.track.slow}</option><option value={1}>{text.track.normal}</option>
                            </select>
                          </label>
                        </>
                      ) : <p className="text-sm text-slate-700">{text.track.loadingVoice}</p>}
                    </section>
                  )}

                  {replyImages.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="font-semibold text-slate-900">{text.track.prescriptionImages}</h3>
                      <p className="text-sm text-slate-700">{text.track.originalAttachmentNotice}</p>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {replyImages.map((file) => (
                          <button key={file.id} type="button" onClick={() => void openReplyImage(file)} className="min-h-24 rounded-xl border border-slate-300 bg-slate-50 p-3 text-left font-semibold text-sky-800">
                            {file.mime === "application/pdf" ? text.track.openPdf : text.track.viewImage}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  <Alert variant="info">{text.track.replyNotice}</Alert>
                  {imageError && <Alert variant="warning">{imageError}</Alert>}
                  {replyQuery.isError && <ErrorState title={text.dashboard.replyErrorTitle} message={text.track.refreshError} retryLabel={text.dashboard.retry} onRetry={() => void replyQuery.refetch()} />}
                </div>
              ) : (
                <Alert variant="info">
                  {text.track.waitingReply}
                </Alert>
              )}
            </CardBody>
          </Card>
        )}

        {!hasConsultation && (
          <div className="text-center">
            <Link to="/start" className="text-small font-semibold text-brand-700 hover:underline">
              {text.track.newProblem}
            </Link>
          </div>
        )}
      </div>
      <Modal open={Boolean(activeImage)} onClose={closeReplyImage} title={text.track.imageTitle}>
        {activeImage && activeImageUrl && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setImageZoom((value) => Math.max(1, value - 0.25))} aria-label={text.track.zoomOut}><ZoomOut className="h-4 w-4" /></Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setImageZoom((value) => Math.min(3, value + 0.25))} aria-label={text.track.zoomIn}><ZoomIn className="h-4 w-4" /></Button>
              </div>
              <div className="flex items-center gap-2">
                <a href={activeImageUrl} download={activeImage.name} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 font-semibold text-sky-800"><Download className="h-4 w-4" /> {text.track.download}</a>
                <Button type="button" variant="secondary" size="sm" onClick={() => {
                  const printWindow = window.open(activeImageUrl, "_blank");
                  printWindow?.addEventListener("load", () => printWindow.print(), { once: true });
                }}><Printer className="h-4 w-4" /> {text.track.print}</Button>
              </div>
            </div>
            {activeImage.mime === "application/pdf" ? (
              <iframe title={text.track.pdfTitle} src={activeImageUrl} className="h-[70vh] w-full rounded-xl border" style={{ transform: `scale(${imageZoom})`, transformOrigin: "top center" }} />
            ) : (
              <div className="max-h-[70vh] overflow-auto rounded-xl bg-slate-100 p-2 text-center">
                <img src={activeImageUrl} alt={text.track.imageAlt} className="mx-auto max-h-full max-w-full object-contain" style={{ transform: `scale(${imageZoom})`, transformOrigin: "top center" }} />
              </div>
            )}
          </div>
        )}
      </Modal>
    </PatientLayout>
  );
}
