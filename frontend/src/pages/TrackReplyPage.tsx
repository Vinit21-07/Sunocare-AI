import { type FormEvent, useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { CheckCircle2, Clock, Download, HelpCircle, Pause, Play, Printer, Send, Stethoscope, ZoomIn, ZoomOut } from "lucide-react";
import { PageContainer, PublicLayout } from "../components/layout";
import { AIGeneratedBadge, Alert, Badge, Button, Card, CardBody, Input, ListenButton, Modal } from "../components/ui";
import { intakeEn } from "../content/intake.en";
import { intakeHi } from "../content/intake.hi";
import { intakeMr } from "../content/intake.mr";
import { formatAccessCode } from "../content/intakeTranslations";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { DictationButton } from "../features/audio/DictationButton";
import { ApiError, answerIntakeQuestion, fetchAiStatus, fetchPatientReply, fetchPatientReplyFile, fetchIntakeStatus, resumeGuestSession } from "../lib/api";

function QuestionAnswerInput({
  value,
  language,
  onChange,
}: {
  value: string;
  language: string;
  onChange: (value: string) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-2">
      <Input ref={field} label="Your answer" value={value} onChange={(event) => onChange(event.target.value)} placeholder="Type or dictate your reply..." />
      <DictationButton field={field} language={language} value={value} onChange={onChange} />
    </div>
  );
}

export function TrackReplyPage() {
  useDocumentMeta({
    title: "Check Reply — SunoCare AI",
    description: "Enter your 8-character consultation code to check your status and doctor reply.",
  });

  const queryClient = useQueryClient();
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
  const audioRef = useRef<HTMLAudioElement>(null);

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

  const aiStatusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: fetchAiStatus,
  });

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
      setResumeError(err instanceof ApiError ? err.message : "Code not found or expired");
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
  const ttsConfigured = Boolean(aiStatusQuery.data?.tts_configured);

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
    }).catch(() => setImageError("The doctor's voice message could not be loaded."));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [doctorVoice?.id]);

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
      setImageError("This reply file could not be opened.");
    }
  };

  const closeReplyImage = () => {
    setActiveImage(null);
    setActiveImageUrl((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return null;
    });
  };

  const labels =
    data?.patient_language === "mr-IN"
      ? intakeMr
      : data?.patient_language === "hi-IN"
      ? intakeHi
      : intakeEn;

  const adviceText =
    data?.doctor_advice_level && data.doctor_advice_level !== "not_selected"
      ? labels.adviceLabels[data.doctor_advice_level] ?? data.doctor_advice_level
      : null;

  return (
    <PublicLayout breadcrumbLabel="Check reply">
      <PageContainer maxWidth="md" className="py-10 sm:py-14 space-y-8">
        <div className="space-y-2">
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            Check your doctor&apos;s reply
          </h1>
          <p className="text-body text-ink-600">
            Enter your 8-character code (for example <code>ABCD-EFGH</code>) to view your
            consultation status. This page refreshes automatically every 15 seconds.
          </p>
        </div>

        <Card className="print:hidden">
          <CardBody>
            <form onSubmit={(e) => void handleResume(e)} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <Input
                  label="Access code"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="XXXX-XXXX"
                />
              </div>
              <Button type="submit" variant="primary" size="lg" loading={isResuming}>
                Check status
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
                  <p className="text-caption font-semibold uppercase text-ink-500">Access Code</p>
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
                  Print
                </Button>
              </div>

              {/* Status Timeline */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/50 p-3">
                  <CheckCircle2
                    className={isSent ? "h-5 w-5 text-success-600" : "h-5 w-5 text-ink-300"}
                    aria-hidden="true"
                  />
                  <span className="text-small font-semibold text-ink-900">Sent</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/50 p-3">
                  <Stethoscope
                    className={isSeen ? "h-5 w-5 text-brand-600" : "h-5 w-5 text-ink-300"}
                    aria-hidden="true"
                  />
                  <span className="text-small font-semibold text-ink-900">Seen by a doctor</span>
                </div>
                <div className="flex items-center gap-2.5 rounded-xl border border-ink-200 bg-ink-50/50 p-3">
                  <Clock
                    className={isReplied ? "h-5 w-5 text-success-600" : "h-5 w-5 text-ink-300"}
                    aria-hidden="true"
                  />
                  <span className="text-small font-semibold text-ink-900">Reply ready</span>
                  {data?.reply_unseen && <span className="h-2.5 w-2.5 rounded-full bg-rose-600" aria-label="New doctor reply" />}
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
                      The doctor asked you a question
                    </p>
                  </div>

                  {questions.map((q) => (
                    <div key={q.id} className="rounded-xl bg-white p-3.5 border border-ink-200 space-y-2">
                      <p className="text-small font-semibold text-ink-900">{q.question_text}</p>
                      <ListenButton
                        text={q.question_text}
                        language={data?.patient_language ?? "en-IN"}
                        ttsConfigured={ttsConfigured}
                        label="Listen to question"
                        showPaceSelector={false}
                      />
                      {q.answer_text ? (
                        <p className="text-small text-ink-700">Your answer: {q.answer_text}</p>
                      ) : (
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                          <div className="flex-1">
                            <QuestionAnswerInput
                              value={answers[q.id] ?? ""}
                              language={data?.patient_language ?? "en-IN"}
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
                            Send
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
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

                  {(replyQuery.data?.translated_text ?? data.doctor_reply_translated) && (
                    <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-caption font-semibold uppercase text-brand-800">Text in your language</span>
                        <AIGeneratedBadge />
                      </div>
                      <p className="text-body text-ink-900 whitespace-pre-wrap">
                        {replyQuery.data?.translated_text ?? data.doctor_reply_translated}
                      </p>
                    </div>
                  )}

                  <div className="rounded-2xl border border-ink-200 bg-white p-4 space-y-1">
                    <span className="text-caption font-semibold uppercase text-ink-500">
                      Doctor&apos;s original words ({replyQuery.data?.text_language ?? data.doctor_reply_source_lang ?? "language not stated"})
                    </span>
                    <p className="text-body text-ink-900 whitespace-pre-wrap">
                      {replyQuery.data?.text ?? data.doctor_reply_text ?? "No text message was attached."}
                    </p>
                    {(replyQuery.data?.followup_text ?? data.doctor_followup_text) && (
                      <p className="pt-2 text-small text-ink-700">
                        Follow-up: {replyQuery.data?.followup_text ?? data.doctor_followup_text}
                      </p>
                    )}
                  </div>

                  {(replyQuery.data?.translated_text ?? data.doctor_reply_translated ?? data.doctor_reply_text) && (
                    <ListenButton
                      text={replyQuery.data?.translated_text ?? data.doctor_reply_translated ?? data.doctor_reply_text ?? ""}
                      language={replyQuery.data?.translated_language ?? data.doctor_reply_lang ?? data.patient_language ?? "en-IN"}
                      ttsConfigured={ttsConfigured}
                      label="Listen to doctor's reply"
                      showPaceSelector
                    />
                  )}

                  {doctorVoice && (
                    <section className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                      <h3 className="font-semibold text-slate-900">Doctor voice message</h3>
                      {patientVoiceUrl ? (
                        <>
                          <button type="button" className="min-h-14 w-full rounded-xl bg-sky-700 px-5 text-lg font-bold text-white" onClick={() => {
                            if (audioRef.current?.paused) void audioRef.current.play();
                            else audioRef.current?.pause();
                          }}>
                            {voicePlaying ? <Pause className="mr-2 inline h-5 w-5" /> : <Play className="mr-2 inline h-5 w-5" />}
                            {voicePlaying ? "Pause doctor's voice" : "Play doctor's voice"}
                          </button>
                          <audio ref={audioRef} src={patientVoiceUrl} controls preload="none" className="w-full" onPlay={() => setVoicePlaying(true)} onPause={() => setVoicePlaying(false)} onEnded={() => setVoicePlaying(false)} />
                          <label className="flex items-center gap-2 text-sm">Playback speed
                            <select value={voiceSpeed} onChange={(event) => setVoiceSpeed(Number(event.target.value))} className="min-h-10 rounded-lg border border-slate-300 bg-white px-3">
                              <option value={0.75}>Slow</option><option value={1}>Normal</option>
                            </select>
                          </label>
                        </>
                      ) : <p className="text-sm text-slate-700">Loading the voice message…</p>}
                    </section>
                  )}

                  {replyImages.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="font-semibold text-slate-900">Prescription image(s)</h3>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {replyImages.map((file) => (
                          <button key={file.id} type="button" onClick={() => void openReplyImage(file)} className="min-h-24 rounded-xl border border-slate-300 bg-slate-50 p-3 text-left font-semibold text-sky-800">
                            {file.mime === "application/pdf" ? "Open prescription PDF" : "View prescription image"}
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  <Alert variant="info">
                    {replyQuery.data?.notice ?? data.doctor_reply_notice ?? "Advice written by your doctor. This app does not create or check medicines."}
                  </Alert>
                  {imageError && <Alert variant="warning">{imageError}</Alert>}
                  {replyQuery.isError && <Alert variant="warning">Reply details could not be refreshed.</Alert>}
                </div>
              ) : (
                <Alert variant="info">
                  A doctor has not replied yet. Check back soon—your code stays valid for 72 hours.
                </Alert>
              )}
            </CardBody>
          </Card>
        )}

        {!hasConsultation && (
          <div className="text-center">
            <Link to="/start" className="text-small font-semibold text-brand-700 hover:underline">
              Need to describe a new problem? Start here
            </Link>
          </div>
        )}
      </PageContainer>
      <Modal open={Boolean(activeImage)} onClose={closeReplyImage} title="Prescription image">
        {activeImage && activeImageUrl && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button type="button" variant="secondary" size="sm" onClick={() => setImageZoom((value) => Math.max(1, value - 0.25))} aria-label="Zoom out"><ZoomOut className="h-4 w-4" /></Button>
                <Button type="button" variant="secondary" size="sm" onClick={() => setImageZoom((value) => Math.min(3, value + 0.25))} aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></Button>
              </div>
              <div className="flex items-center gap-2">
                <a href={activeImageUrl} download={activeImage.name} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 px-3 font-semibold text-sky-800"><Download className="h-4 w-4" /> Download</a>
                <Button type="button" variant="secondary" size="sm" onClick={() => {
                  const printWindow = window.open(activeImageUrl, "_blank");
                  printWindow?.addEventListener("load", () => printWindow.print(), { once: true });
                }}><Printer className="h-4 w-4" /> Print</Button>
              </div>
            </div>
            {activeImage.mime === "application/pdf" ? (
              <iframe title="Prescription PDF" src={activeImageUrl} className="h-[70vh] w-full rounded-xl border" style={{ transform: `scale(${imageZoom})`, transformOrigin: "top center" }} />
            ) : (
              <div className="max-h-[70vh] overflow-auto rounded-xl bg-slate-100 p-2 text-center">
                <img src={activeImageUrl} alt="Doctor's prescription image" className="mx-auto max-h-full max-w-full object-contain" style={{ transform: `scale(${imageZoom})`, transformOrigin: "top center" }} />
              </div>
            )}
          </div>
        )}
      </Modal>
    </PublicLayout>
  );
}
