import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Languages,
  Phone,
  Printer,
  Send,
  UserCheck,
} from "lucide-react";
import { AppShell } from "../components/layout";
import {
  AIGeneratedBadge,
  Alert,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorState,
  Modal,
  Skeleton,
  useToast,
} from "../components/ui";
import { doctorNavItems } from "../config/navigation";
import { getSymptomLabel } from "../content/intakeTranslations";
import { getDoctorUi } from "../content/doctorUi";
import { patientLanguageOptions } from "../content/patientLanguage";
import { LanguageDropdown } from "../components/ui/LanguageDropdown";
import { DictationButton } from "../features/audio/DictationButton";
import { useAuth } from "../features/auth/AuthContext";
import {
  ApiError,
  type ConsultationStatus,
  approvePatientFacts,
  claimConsultation,
  fetchAiStatus,
  fetchDoctorConsultationDetail,
  getDoctorFileUrl,
  replyToConsultation,
  uploadDoctorReplyFile,
  setDoctorInterfaceLanguage,
  setDoctorSpeakingLanguage,
  translateText,
} from "../lib/api";

const statusVariant: Record<ConsultationStatus, BadgeVariant> = {
  draft: "neutral",
  submitted: "warning",
  reviewed: "info",
  replied: "success",
};

const statusLabel: Record<ConsultationStatus, string> = {
  draft: "Draft",
  submitted: "Open / Submitted",
  reviewed: "Reviewed",
  replied: "Replied",
};

function formatIndiaDateTime(isoString: string | null): string {
  if (!isoString) return "Not stated";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function renderExplicitStatus(status: string | null | undefined, positiveText?: string): string {
  if (status === "none") return "Patient said none";
  if (status === "not_sure") return "Patient not sure";
  if (positiveText === "None") return "Patient said none";
  if (positiveText === "Not sure") return "Patient not sure";
  if (positiveText === "Yes; details not stated") return "Patient said yes; details not stated";
  if (positiveText === "Taking medicines; details not stated") return "Patient said they are taking medicines; details not stated";
  if (positiveText) return positiveText;
  return "Not stated";
}

function hasPatientAnswer(section?: Record<string, unknown> | null): boolean {
  return Object.values(section ?? {}).some((value) => {
    if (Array.isArray(value)) return value.length > 0;
    return value !== null && value !== undefined && value !== "";
  });
}

export function DoctorConsultationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [replyText, setReplyText] = useState("");
  const [replyFiles, setReplyFiles] = useState<Array<{ id: string; file: File; kind: "rx_voice" | "rx_image" }>>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [recording, setRecording] = useState(false);
  const [confirmedInstructions, setConfirmedInstructions] = useState(false);
  const [confirmedReplyDraft, setConfirmedReplyDraft] = useState<string | null>(null);
  const [previewedText, setPreviewedText] = useState<string | null>(null);
  const [recordedVoiceUrl, setRecordedVoiceUrl] = useState<string | null>(null);
  const [photoPreviews, setPhotoPreviews] = useState<Record<string, string>>({});
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const [previewTranslation, setPreviewTranslation] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [doctorCaseTranslation, setDoctorCaseTranslation] = useState<{ translated_text: string } | null>(null);
  const [doctorCaseTranslationFailed, setDoctorCaseTranslationFailed] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [copiedCase, setCopiedCase] = useState(false);
  const [doctorLanguage, setDoctorLanguage] = useState("en-IN");
  const [doctorUiLanguage, setDoctorUiLanguage] = useState("en-IN");
  const [attested, setAttested] = useState(false);
  const replyRef = useRef<HTMLTextAreaElement>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["doctor", "consultation", id],
    queryFn: () => fetchDoctorConsultationDetail(id!),
    enabled: Boolean(id),
    retry: 2,
  });

  const aiStatusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: fetchAiStatus,
  });

  useEffect(() => {
    if (data?.doctor_reply_text && !replyText) setReplyText(data.doctor_reply_text);
  }, [data]);

  useEffect(() => {
    const source = data?.patient_language ?? "en-IN";
    if (!data?.transcript_original?.trim() || source === doctorLanguage) {
      setDoctorCaseTranslation(null);
      setDoctorCaseTranslationFailed(false);
      return;
    }
    let cancelled = false;
    void translateText({ text: data.transcript_original, source_language: source, target_language: doctorLanguage })
      .then((result) => { if (!cancelled) { setDoctorCaseTranslation(result); setDoctorCaseTranslationFailed(false); } })
      .catch(() => { if (!cancelled) { setDoctorCaseTranslation(null); setDoctorCaseTranslationFailed(true); } });
    return () => { cancelled = true; };
  }, [data?.id, data?.transcript_original, data?.patient_language, doctorLanguage]);

  useEffect(() => {
    if (user?.speaking_language) setDoctorLanguage(user.speaking_language);
    if (user?.interface_language) setDoctorUiLanguage(user.interface_language);
  }, [user?.speaking_language, user?.interface_language]);

  useEffect(() => {
    void setDoctorSpeakingLanguage(doctorLanguage).catch(() => undefined);
  }, [doctorLanguage]);


  useEffect(() => {
    document.documentElement.lang = doctorUiLanguage;
    document.documentElement.dir = ["ur-IN", "sd-IN", "ks-IN"].includes(doctorUiLanguage) ? "rtl" : "ltr";
  }, [doctorUiLanguage]);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["doctor"] });
    await refetch();
  };

  const approveFactsMutation = useMutation({
    mutationFn: () => approvePatientFacts(id!),
    onSuccess: async () => {
      toast({ title: "Patient facts approved", variant: "success" });
      await invalidateAll();
    },
    onError: (err) => toast({ title: "Could not approve facts", description: err instanceof ApiError ? err.message : "Please try again.", variant: "danger" }),
  });

  const claimMutation = useMutation({
    mutationFn: () => claimConsultation(id!),
    onSuccess: async () => {
      toast({ title: t.detail.claim, variant: "success" });
      await invalidateAll();
    },
    onError: (err) => {
      toast({
        title: t.detail.claimErrorTitle,
        description: err instanceof ApiError ? err.message : t.detail.loadError,
        variant: "danger",
      });
    },
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      return replyToConsultation(id!, replyText, "not_selected", "", {
        textLanguage: doctorLanguage,
        translatedText: previewTranslation,
        translatedLanguage: previewTranslation ? patientLang : null,
        attested,
        fileIds: replyFiles.map((file) => file.id),
      });
    },
    onSuccess: async () => {
      toast({ title: t.detail.send, variant: "success" });
      await invalidateAll();
    },
    onError: (err) => {
      toast({
        title: t.detail.replyErrorTitle,
        description: err instanceof ApiError ? err.message : t.detail.loadError,
        variant: "danger",
      });
    },
  });

  useEffect(() => () => {
    if (recordedVoiceUrl) URL.revokeObjectURL(recordedVoiceUrl);
  }, [recordedVoiceUrl]);

  useEffect(() => () => {
    Object.values(photoPreviews).forEach((url) => URL.revokeObjectURL(url));
  }, [photoPreviews]);

  const handleReplyFile = async (file: File, kind: "rx_voice" | "rx_image") => {
    if (!id || !isClaimedByMe) return;
    setUploadingFiles(true);
    try {
      const uploaded = await uploadDoctorReplyFile(id, file, kind, file.name);
      setReplyFiles((current) => [...current, { id: uploaded.id, file, kind }]);
      if (kind === "rx_image" && file.type.startsWith("image/")) {
        setPhotoPreviews((current) => ({ ...current, [uploaded.id]: URL.createObjectURL(file) }));
      }
      setConfirmedInstructions(false);
      setConfirmedReplyDraft(null);
      setPreviewTranslation(null);
      setPreviewedText(null);
    } catch (err) {
      toast({ title: "Could not upload attachment", description: err instanceof ApiError ? err.message : "Please try another file.", variant: "danger" });
    } finally {
      setUploadingFiles(false);
    }
  };

  const startReplyRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast({ title: "Voice recording is not supported in this browser", variant: "danger" });
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const supportedType = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, supportedType ? { mimeType: supportedType } : undefined);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) recordedChunksRef.current.push(event.data); };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        if (!blob.size) return;
        if (blob.size > 8 * 1024 * 1024) {
          toast({ title: "Voice message is larger than 8 MB", variant: "danger" });
          return;
        }
        const ext = blob.type.includes("mp4") ? "m4a" : "webm";
        const recordedFile = new File([blob], `doctor-reply.${ext}`, { type: blob.type });
        setRecordedVoiceUrl(URL.createObjectURL(blob));
        void handleReplyFile(recordedFile, "rx_voice");
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      toast({ title: "Microphone access was not available", variant: "danger" });
    }
  };

  const stopReplyRecording = () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
      setRecording(false);
    }
  };

  const previewMutation = useMutation({
    mutationFn: () =>
      translateText({
        text: replyText.trim(),
        source_language: doctorLanguage,
        target_language: data?.patient_language ?? "hi-IN",
      }),
    onSuccess: (res) => {
      setPreviewError(null);
      setPreviewTranslation(res.translated_text);
      setPreviewedText(replyText.trim());
      setConfirmedReplyDraft(null);
    },
    onError: (err) => {
      setPreviewTranslation(null);
      setPreviewedText(null);
      setPreviewError(err instanceof ApiError ? err.message : "Translation preview failed.");
    },
  });

  const handleSignOut = async () => {
    await logout();
    navigate("/doctor/login", { replace: true });
  };

  const handleSignOutEverywhere = async () => {
    await logoutAll();
    navigate("/doctor/login", { replace: true });
  };

  const fullName = user?.full_name ?? "Doctor";
  const t = getDoctorUi(doctorUiLanguage);
  const patientLang = data?.patient_language ?? "en-IN";
  const translationConfigured = Boolean(aiStatusQuery.data?.translation_configured);
  const needsTranslation = patientLang !== doctorLanguage && translationConfigured;
  const isClaimedByMe = data?.doctor_id === user?.id;
  const replyNeedsReview = needsTranslation || replyFiles.some((file) => file.kind === "rx_image");
  const patientVoiceFile = data?.files?.find((file) => file.kind === "patient_voice");
  const caseFiles = data?.files?.filter((file) => !["patient_voice", "rx_voice", "rx_image"].includes(file.kind)) ?? [];
  const symptoms = data?.symptoms ?? [];
  const bodyAreas = data?.body_areas ?? [];
  const hasUrgentSymptom =
    symptoms.some((s) =>
      ["chest_pain", "breathless", "fainting", "seizure", "heavy_bleeding"].includes(s)
    ) || (data?.severity !== null && data?.severity !== undefined && data.severity >= 8);

  const details = data?.intake_details;
  const about = details?.about_you;
  const problem = details?.problem_details;
  const history = details?.health_history;
  const medsAllergies = details?.medicines_allergies;
  const readings = details?.readings;
  const hasCourseDetails = Boolean(
    data?.duration_text ||
      data?.severity !== null && data?.severity !== undefined ||
      symptoms.length ||
      bodyAreas.length ||
      hasPatientAnswer(problem)
  );
  const hasReadingDetails = hasPatientAnswer(readings);
  const hasHealthHistory = hasPatientAnswer(history);
  const hasMedicinesAllergies =
    hasPatientAnswer(medsAllergies) || Boolean(data?.medicines_text || data?.allergies_text);
  const hasReportFiles = Boolean(patientVoiceFile || caseFiles.length);


  useEffect(() => {
    if (!needsTranslation || !replyText.trim() || data?.status === "replied") return;
    const timer = window.setTimeout(() => previewMutation.mutate(), 500);
    return () => window.clearTimeout(timer);
  }, [data?.status, doctorLanguage, needsTranslation, patientLang, replyText, translationConfigured]);

  const handleCopyPlainText = async () => {
    if (!data) return;
    const text = [
      `SunoCare AI — Case Sheet (Patient-reported, not verified)`,
      `Name: ${about?.preferred_name ?? "Not given"} | Age: ${about?.age_years ?? about?.age_group ?? "Not stated"} | Sex: ${about?.sex ?? "Not stated"}`,
      `Weight: ${about?.weight_kg !== null && about?.weight_kg !== undefined ? `${about.weight_kg} kg` : about?.weight_known === false ? "Patient does not know" : "Not stated"} | Height: ${about?.height_cm !== null && about?.height_cm !== undefined ? `${about.height_cm} cm` : about?.height_known === false ? "Patient does not know" : "Not stated"}`,
      `Language: ${data.patient_language ?? "Not stated"} | Submitted: ${formatIndiaDateTime(data.submitted_at)}`,
      `Original statement: ${data.transcript_edited ?? data.transcript_original ?? "Not stated"}`,
      `AI translation (EN): ${data.translation_en ?? "Not stated"}`,
      `Symptoms: ${symptoms.length ? symptoms.join(", ") : "Not stated"}`,
      `Medicines: ${medsAllergies?.medicines_status ?? data.medicines_text ?? "Not stated"}`,
      `Allergies: ${medsAllergies?.allergies_status ?? data.allergies_text ?? "Not stated"}`,
    ].join("\n");
    try {
      if (!navigator.clipboard) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(text);
      setCopiedCase(true);
    } catch {
      toast({ title: t.detail.copyError, variant: "danger" });
      return;
    }
    window.setTimeout(() => setCopiedCase(false), 2000);
  };

  return (
    <AppShell
      pageTitle={t.detail.caseSheet}
      navItems={doctorNavItems}
      userName={fullName}
      userRole="doctor"
      onSignOut={handleSignOut}
      onSignOutEverywhere={handleSignOutEverywhere}
    >
      <div className="space-y-6 print:space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
          <Link to="/doctor">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {t.detail.back}
            </Button>
          </Link>
          {data && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyPlainText()}
                leftIcon={copiedCase ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              >
                {copiedCase ? t.common.copied : t.detail.copy}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
                leftIcon={<Printer className="h-4 w-4" />}
              >
                {t.detail.print}
              </Button>
              <Badge variant={statusVariant[data.status]}>{statusLabel[data.status]}</Badge>
            </div>
          )}
        </div>

        {isLoading && (
          <div className="grid gap-6 lg:grid-cols-2" aria-label={t.detail.loadErrorTitle} role="status">
            <Skeleton variant="rectangular" className="h-72 rounded-2xl" />
            <Skeleton variant="rectangular" className="h-72 rounded-2xl" />
          </div>
        )}

        {isError && (
          <ErrorState
            title={t.detail.loadErrorTitle}
            message={
              error instanceof ApiError
                ? error.message
                : t.detail.loadError
            }
            retryLabel={t.dashboard.retry}
            onRetry={() => void refetch()}
          />
        )}

        {data && (
          <>
            {/* Header Strip */}
            <Card>
              <CardBody className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="font-display text-h2 font-bold text-ink-900">
                      {about?.preferred_name ?? "Not given"}
                    </h1>
                    <Badge variant="warning">Patient-reported, not verified</Badge>
                  </div>
                  <p className="text-small text-ink-600">
                    Age: {about?.age_years ?? about?.age_group?.replace(/_/g, " ") ?? "Not stated"} ·
                    Sex: {about?.sex?.replace(/_/g, " ") ?? "Not stated"} · Language:{" "}
                    {data.patient_language ?? "Not stated"} · Helper:{" "}
                    {data.helper_role ?? "Not stated"} · Submitted:{" "}
                    {formatIndiaDateTime(data.submitted_at)} · Weight: {about?.weight_kg !== null && about?.weight_kg !== undefined ? `${about.weight_kg} kg` : about?.weight_known === false ? "Patient does not know" : "Not stated"} · Height: {about?.height_cm !== null && about?.height_cm !== undefined ? `${about.height_cm} cm` : about?.height_known === false ? "Patient does not know" : "Not stated"}
                  </p>
                  {data.callback_phone && (
                    <p className="inline-flex items-center gap-1.5 text-small font-semibold text-brand-700">
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      Callback consented: {data.callback_phone}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 print:hidden">
                  {hasUrgentSymptom && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-caption font-semibold text-amber-900">
                      <AlertTriangle className="h-4 w-4 text-amber-600" aria-hidden="true" />
                      Patient selected: chest pain / breathless / severe symptom
                    </span>
                  )}

                  {!data.claimed_at && (
                    <Button
                      variant="primary"
                      onClick={() => claimMutation.mutate()}
                      loading={claimMutation.isPending}
                    >
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                      Claim consultation
                    </Button>
                  )}
                </div>
              </CardBody>
            </Card>

            {/* Two-column Case Sheet */}
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Left: Complaint, Course, Symptoms, Self-measured readings */}
              <div className="space-y-6">
                <Card>
                  <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-h4 font-semibold text-ink-900">Complaint &amp; words</h2>
                    <Badge variant="neutral">{data.patient_language ?? "Not stated"}</Badge>
                  </CardHeader>
                  <CardBody className="space-y-4">
                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">
                        {t.detail.original}
                      </p>
                      <div className="mt-1 rounded-xl border border-ink-200 bg-ink-50/50 p-3.5 text-body text-ink-900 whitespace-pre-wrap">
                        {data.transcript_original?.trim() || "Not stated"}
                      </div>
                    </div>

                    {data.extracted_facts && <section className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3" aria-label="Patient-cited facts">
                      <h3 className="font-semibold">Patient-cited facts</h3>
                      <ul className="mt-2 space-y-2">{(["symptom", "duration", "negation", "medicines", "allergies"] as const).map((category) => {
                        const facts = data.extracted_facts?.filter((fact) => fact.category === category) ?? [];
                        return <li key={category}><strong className="capitalize">{category}:</strong> {facts.length ? facts.map((fact, index) => <p key={`${fact.quote}-${index}`} className="ml-3">{fact.value} — <q>{fact.quote}</q></p>) : "Not stated"}</li>;
                      })}</ul>
                      <p className="mt-2 text-small">Patient confirmed: {data.patient_facts_confirmed_at ? new Date(data.patient_facts_confirmed_at).toLocaleString(doctorUiLanguage) : "Not confirmed"}</p>
                      <p className="text-small">Doctor approved: {data.doctor_facts_approved_at ? new Date(data.doctor_facts_approved_at).toLocaleString(doctorUiLanguage) : "Not approved"}</p>
                      {data.patient_facts_confirmed_at && isClaimedByMe && !data.doctor_facts_approved_at && <Button size="sm" className="mt-2" onClick={() => approveFactsMutation.mutate()} loading={approveFactsMutation.isPending}>Approve cited facts</Button>}
                    </section>}

                    {data.transcript_edited && (
                      <div>
                        <p className="text-caption font-semibold uppercase text-ink-500">
                          {t.detail.patientEdited}
                        </p>
                        <div className="mt-1 rounded-xl border border-brand-200 bg-brand-50/40 p-3.5 text-body text-ink-900 whitespace-pre-wrap">
                          {data.transcript_edited}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-caption font-semibold uppercase text-ink-500">
                          {t.detail.translation} ({doctorLanguage})
                        </p>
                        {doctorCaseTranslation && <AIGeneratedBadge />}
                      </div>
                      <div className="mt-1 rounded-xl border border-ink-200 bg-white p-3.5 text-body text-ink-900 whitespace-pre-wrap">
                        {doctorCaseTranslation?.translated_text ?? data.translation_en?.trim() ?? data.transcript_original?.trim() ?? "Not stated"}
                      </div>
                      <div className="mt-2 rounded-xl border border-ink-200 bg-ink-50/50 p-3.5 text-body text-ink-900 whitespace-pre-wrap">
                        <strong>{t.detail.original}:</strong> {data.transcript_original?.trim() || "Not stated"}
                      </div>
                      {doctorCaseTranslationFailed && <p className="text-caption text-amber-800">{t.detail.translationUnavailable}</p>}
                    </div>
                  </CardBody>
                </Card>

                <Card className={hasCourseDetails ? undefined : "hidden"}>
                  <CardHeader>
                    <h2 className="text-h4 font-semibold text-ink-900">Course, symptoms &amp; body areas</h2>
                  </CardHeader>
                  <CardBody className="space-y-4 text-small">
                    <dl className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <dt className="text-caption font-semibold uppercase text-ink-500">Onset</dt>
                        <dd className="mt-0.5 text-ink-900">{problem?.onset?.replace(/_/g, " ") ?? "Not stated"}</dd>
                      </div>
                      <div>
                        <dt className="text-caption font-semibold uppercase text-ink-500">Course</dt>
                        <dd className="mt-0.5 text-ink-900">{problem?.course?.replace(/_/g, " ") ?? "Not stated"}</dd>
                      </div>
                      <div>
                        <dt className="text-caption font-semibold uppercase text-ink-500">Duration</dt>
                        <dd className="mt-0.5 text-ink-900">{data.duration_text ?? "Not stated"}</dd>
                      </div>
                      <div>
                        <dt className="text-caption font-semibold uppercase text-ink-500">Severity (0–10)</dt>
                        <dd className="mt-0.5 text-ink-900">
                          {data.severity !== null && data.severity !== undefined ? `${data.severity} / 10` : "Not stated"}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-caption font-semibold uppercase text-ink-500">Similar before</dt>
                        <dd className="mt-0.5 text-ink-900">{problem?.similar_before ?? "Not stated"}</dd>
                      </div>
                      <div>
                        <dt className="text-caption font-semibold uppercase text-ink-500">Home contacts ill</dt>
                        <dd className="mt-0.5 text-ink-900">{problem?.home_contacts_ill ?? "Not stated"}</dd>
                      </div>
                    </dl>

                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">Symptoms</p>
                      {symptoms.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {symptoms.map((key) => (
                            <Badge key={key} variant="info">
                              {getSymptomLabel(key, "en-IN")}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 text-ink-600">Not stated</p>
                      )}
                    </div>

                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">Body areas</p>
                      {bodyAreas.length > 0 ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {bodyAreas.map((area) => (
                            <Badge key={area} variant="neutral">
                              {area.replace(/_/g, " ")}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="mt-1 text-ink-600">Not stated</p>
                      )}
                    </div>
                  </CardBody>
                </Card>

                <Card className={hasReadingDetails ? undefined : "hidden"}>
                  <CardHeader>
                    <h2 className="text-h4 font-semibold text-ink-900">
                      Self-measured readings (uninterpreted)
                    </h2>
                  </CardHeader>
                  <CardBody className="grid gap-3 sm:grid-cols-2 text-small">
                    <div>
                      <p className="text-caption uppercase text-ink-500">When measured</p>
                      <p className="text-ink-900">{readings?.measured_when?.replace(/_/g, " ") ?? "Not stated"}</p>
                    </div>
                    <div>
                      <p className="text-caption uppercase text-ink-500">Temperature</p>
                      <p className="text-ink-900">
                        {readings?.temperature_value ? `${readings.temperature_value} °${readings.temperature_unit ?? "F"}` : "Not stated"}
                      </p>
                    </div>
                    <div>
                      <p className="text-caption uppercase text-ink-500">Pulse</p>
                      <p className="text-ink-900">{readings?.pulse_bpm ? `${readings.pulse_bpm} bpm` : "Not stated"}</p>
                    </div>
                    <div>
                      <p className="text-caption uppercase text-ink-500">Blood pressure</p>
                      <p className="text-ink-900">
                        {readings?.bp_systolic || readings?.bp_diastolic
                          ? `${readings.bp_systolic ?? "?"}/${readings.bp_diastolic ?? "?"} mmHg`
                          : "Not stated"}
                      </p>
                    </div>
                    <div>
                      <p className="text-caption uppercase text-ink-500">Oxygen (SpO2)</p>
                      <p className="text-ink-900">{readings?.spo2_percent ? `${readings.spo2_percent}%` : "Not stated"}</p>
                    </div>
                    <div>
                      <p className="text-caption uppercase text-ink-500">Blood sugar</p>
                      <p className="text-ink-900">
                        {readings?.sugar_value
                          ? `${readings.sugar_value} ${readings.sugar_unit === "mmol_l" ? "mmol/L" : "mg/dL"} (${readings.sugar_timing?.replace(/_/g, " ") ?? "timing not stated"})`
                          : "Not stated"}
                      </p>
                    </div>
                  </CardBody>
                </Card>
              </div>

              {/* Right: Health history, Medicines table, Allergies, Files */}
              <div className="space-y-6">
                <Card className={hasHealthHistory ? undefined : "hidden"}>
                  <CardHeader>
                    <h2 className="text-h4 font-semibold text-ink-900">
                      Health history &amp; lifestyle
                    </h2>
                  </CardHeader>
                  <CardBody className="space-y-3 text-small">
                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">Conditions</p>
                      <p className="text-ink-900">
                        {renderExplicitStatus(
                          history?.conditions_status,
                          history?.conditions?.length ? history.conditions.join(", ") : undefined
                        )}
                        {history?.conditions_other ? ` (${history.conditions_other})` : ""}
                      </p>
                    </div>
                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">Past surgeries</p>
                      <p className="text-ink-900">
                        {history?.past_surgeries ?? "Not stated"}
                        {history?.past_surgeries_text ? ` — ${history.past_surgeries_text}` : ""}
                      </p>
                    </div>
                    {history?.pregnancy_status && (
                      <div>
                        <p className="text-caption font-semibold uppercase text-ink-500">Pregnancy / breastfeeding</p>
                        <p className="text-ink-900">{history.pregnancy_status.replace(/_/g, " ")}</p>
                      </div>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <p className="text-caption font-semibold uppercase text-ink-500">Tobacco</p>
                        <p className="text-ink-900">{history?.tobacco?.replace(/_/g, " ") ?? "Not stated"}</p>
                      </div>
                      <div>
                        <p className="text-caption font-semibold uppercase text-ink-500">Alcohol</p>
                        <p className="text-ink-900">{history?.alcohol?.replace(/_/g, " ") ?? "Not stated"}</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">Family history</p>
                      <p className="text-ink-900">
                        {renderExplicitStatus(
                          history?.family_history_status,
                          history?.family_history?.length ? history.family_history.join(", ") : undefined
                        )}
                        {history?.family_history_other ? ` (${history.family_history_other})` : ""}
                      </p>
                    </div>
                  </CardBody>
                </Card>

                <Card className={hasMedicinesAllergies ? undefined : "hidden"}>
                  <CardHeader>
                    <h2 className="text-h4 font-semibold text-ink-900">Medicines &amp; allergies</h2>
                  </CardHeader>
                  <CardBody className="space-y-4 text-small">
                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">Current medicines</p>
                      {medsAllergies?.medicines_status === "taking" && (medsAllergies.medicines?.length ?? 0) > 0 ? (
                        <div className="mt-2 overflow-x-auto">
                          <table className="w-full text-left border-collapse text-caption">
                            <thead>
                              <tr className="border-b border-ink-200 text-ink-500">
                                <th className="py-1.5 pr-2">Name</th>
                                <th className="py-1.5 px-2">Dose</th>
                                <th className="py-1.5 pl-2">Frequency</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-ink-100">
                              {medsAllergies.medicines!.map((m, i) => (
                                <tr key={i}>
                                  <td className="py-1.5 pr-2 font-medium text-ink-900">{m.name}</td>
                                  <td className="py-1.5 px-2 text-ink-700">{m.dose_text ?? "Not stated"}</td>
                                  <td className="py-1.5 pl-2 text-ink-700">{m.frequency?.replace(/_/g, " ") ?? "Not stated"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <p className="mt-1 text-ink-900">
                          {renderExplicitStatus(medsAllergies?.medicines_status, data.medicines_text ?? undefined)}
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="text-caption font-semibold uppercase text-ink-500">Allergies</p>
                      {medsAllergies?.allergies_status === "yes" && (medsAllergies.allergies?.length ?? 0) > 0 ? (
                        <ul className="mt-1.5 space-y-1">
                          {medsAllergies.allergies!.map((a, i) => (
                            <li key={i} className="text-ink-900">
                              <strong>{a.substance}</strong> ({a.kind ?? "other"}) — {a.reaction?.replace(/_/g, " ") ?? "reaction not stated"}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-ink-900">
                          {renderExplicitStatus(medsAllergies?.allergies_status, data.allergies_text ?? undefined)}
                        </p>
                      )}
                    </div>
                  </CardBody>
                </Card>

                <Card className={hasReportFiles ? undefined : "hidden"}>
                  <CardHeader>
                    <h2 className="text-h4 font-semibold text-ink-900">Reports &amp; photos</h2>
                  </CardHeader>
                  <CardBody>
                    {patientVoiceFile && (
                      <div className="mb-4 rounded-xl border border-sky-100 p-3">
                        <p className="mb-2 font-semibold text-ink-900">Patient voice recording (consented)</p>
                        {isClaimedByMe ? (
                          <audio controls preload="none" className="w-full" src={getDoctorFileUrl(data.id, patientVoiceFile.id)}>
                            Your browser cannot play this audio recording.
                          </audio>
                        ) : <p className="text-small text-ink-600">Claim this consultation to listen.</p>}
                      </div>
                    )}
                    {caseFiles.length === 0 ? (
                      <p className="text-small text-ink-600">No files uploaded.</p>
                    ) : (
                      <ul className="space-y-2">
                        {caseFiles.map((f) => {
                          const fileUrl = getDoctorFileUrl(data.id, f.id);
                          return (
                            <li
                              key={f.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-ink-200 p-3 text-small"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {f.mime === "application/pdf" ? (
                                  <FileText className="h-4 w-4 text-brand-600 shrink-0" />
                                ) : (
                                  <ImageIcon className="h-4 w-4 text-brand-600 shrink-0" />
                                )}
                                <span className="truncate font-medium text-ink-900">
                                  {f.kind.replace(/_/g, " ")} {f.doc_date_text ? `(${f.doc_date_text})` : ""}
                                </span>
                              </div>
                              {f.mime === "application/pdf" ? (
                                <a
                                  href={fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-brand-700 font-semibold hover:underline shrink-0"
                                >
                                  Open PDF
                                </a>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setLightboxUrl(fileUrl)}
                                  className="text-brand-700 font-semibold hover:underline cursor-pointer shrink-0"
                                >
                                  View photo
                                </button>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </CardBody>
                </Card>
              </div>
            </div>

            <div className="print:hidden">
              {/* Reply to Patient */}
              <Card>
                <CardHeader className="flex items-center gap-2">
                  <Send className="h-5 w-5 text-brand-600" aria-hidden="true" />
                  <h2 className="text-h4 font-semibold text-ink-900">Reply to patient</h2>
                </CardHeader>
                <CardBody className="space-y-4">
                  {!isClaimedByMe && <Alert variant="info">Claim this consultation before preparing a reply.</Alert>}
                  <div className="space-y-1.5">
                    <label htmlFor="doctor-language" className="text-small font-medium text-ink-800">{t.detail.dictation}</label>
                    <select id="doctor-language" value={doctorLanguage} onChange={(event) => {
                      setDoctorLanguage(event.target.value);
                      setPreviewTranslation(null);
                      setPreviewError(null);
                    }} className="min-h-[48px] w-full rounded-lg border border-ink-300 bg-white px-3 text-body text-ink-900">
                      <option value="en-IN">English</option>
                      <option value="hi-IN">Hindi</option>
                      <option value="mr-IN">Marathi</option>
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="doctor-interface-language" className="text-small font-medium text-ink-800">Doctor interface language</label>
                    <LanguageDropdown
                      options={patientLanguageOptions}
                      value={doctorUiLanguage}
                      onChange={(nextLanguage) => {
                        setDoctorUiLanguage(nextLanguage);
                        void setDoctorInterfaceLanguage(nextLanguage).catch(() => undefined);
                      }}
                      label="Choose doctor interface language"
                      searchPlaceholder="Search by language name…"
                      betaLabel="Beta"
                    />
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="doctor-reply-text" className="text-small font-medium text-ink-800">{t.detail.replyText}</label>
                    <textarea
                      ref={replyRef}
                      id="doctor-reply-text"
                      value={replyText}
                      onChange={(event) => {
                        setReplyText(event.target.value);
                        setConfirmedReplyDraft(null);
                        setPreviewTranslation(null);
                        setPreviewedText(null);
                        setPreviewError(null);
                      }}
                      rows={4}
                      maxLength={4000}
                      placeholder={t.detail.replyPlaceholder}
                      disabled={!isClaimedByMe}
                      className="w-full rounded-lg border border-ink-300 bg-white px-3.5 py-2.5 text-body text-ink-900"
                    />
                    <DictationButton
                      field={replyRef}
                      language={doctorLanguage}
                      consultationId={id}
                      mode="doctor"
                      value={replyText}
                      onChange={(value) => { setReplyText(value); setConfirmedReplyDraft(null); setPreviewTranslation(null); setPreviewedText(null); setConfirmedInstructions(false); }}
                      disabled={!isClaimedByMe}
                    />
                  </div>

                  {(needsTranslation || replyFiles.some((file) => file.kind === "rx_image")) && (
                    <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/40 p-3">
                      <div className="flex items-center gap-2"><AIGeneratedBadge /><span className="text-small text-ink-700">{needsTranslation ? `${t.detail.patientTranslation} (${patientLang}); review and edit before sending.` : "Review your typed instructions before sending with the prescription photo."}</span></div>
                      {previewTranslation ? (
                        <>
                          <textarea
                            value={previewTranslation}
                            onChange={(event) => { setPreviewTranslation(event.target.value); setConfirmedReplyDraft(null); setConfirmedInstructions(false); }}
                            rows={3}
                            aria-label="AI-generated translation for patient, editable"
                            className="w-full rounded-lg border border-ink-300 bg-white p-3 text-body text-ink-900"
                          />
                          <p className="text-small text-ink-800"><strong>Original doctor instructions:</strong> {replyText}</p>
                        </>
                      ) : (
                        <p className="text-small text-ink-700">{previewMutation.isPending ? "Preparing translation preview…" : needsTranslation ? "A translation preview will appear here." : "Preview the instructions before confirming."}</p>
                      )}
                      <Button type="button" variant="secondary" size="sm" onClick={() => {
                        if (!needsTranslation) {
                          setPreviewTranslation(replyText.trim());
                          setPreviewedText(replyText.trim());
                          setPreviewError(null);
                        } else previewMutation.mutate();
                      }} loading={needsTranslation && previewMutation.isPending} disabled={!replyText.trim() || !isClaimedByMe}>
                        <Languages className="h-4 w-4" aria-hidden="true" /> {needsTranslation ? "Preview translation" : "Preview instructions"}
                      </Button>
                    </div>
                  )}
                  <div className="space-y-3 rounded-xl border border-sky-200 bg-sky-50 p-3">
                    <h3 className="font-semibold text-ink-900">Attachments for the patient</h3>
                    <p className="text-small text-ink-700">Prescription photo/PDFs are sent as original files only. Do not rely on them as instructions: type or dictate the instructions above.</p>
                    <label className="block text-small font-medium text-ink-800">
                      Add handwritten prescription photo or PDF (upload or camera)
                      <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" disabled={!isClaimedByMe || uploadingFiles} onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (file) void handleReplyFile(file, "rx_image");
                        event.currentTarget.value = "";
                      }} className="mt-1 block w-full text-small" />
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button type="button" variant="secondary" size="sm" onClick={() => void startReplyRecording()} disabled={!isClaimedByMe || recording || uploadingFiles}>Record voice message</Button>
                      {recording && <Button type="button" variant="secondary" size="sm" onClick={stopReplyRecording}>Stop recording</Button>}
                      <label className="text-small font-medium text-ink-800">Or add an audio file
                        <input type="file" accept="audio/*" disabled={!isClaimedByMe || uploadingFiles} onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void handleReplyFile(file, "rx_voice");
                          event.currentTarget.value = "";
                        }} className="mt-1 block w-full text-small" />
                      </label>
                    </div>
                    {uploadingFiles && <p role="status" className="text-small text-ink-700">Uploading attachment…</p>}
                    {replyFiles.length > 0 && <ul className="space-y-2">{replyFiles.map(({ id: fileId, file, kind }) => <li key={fileId} className="flex items-center gap-2 rounded-lg bg-white p-2 text-small text-ink-800"><span>{kind === "rx_voice" ? "Original voice message" : `Original prescription attachment: ${file.name}`}</span>{kind === "rx_voice" && recordedVoiceUrl && <audio controls preload="metadata" src={recordedVoiceUrl} className="max-w-full" />}{kind === "rx_image" && photoPreviews[fileId] && <img src={photoPreviews[fileId]} alt="Prescription photo preview" className="h-16 w-16 rounded object-cover" />}</li>)}</ul>}
                    <p className="text-small font-semibold text-amber-900">The patient will receive the original audio and image/PDF. Prescription images are not read or translated.</p>
                  </div>

                  <p className="rounded-xl bg-slate-100 p-3 text-small text-slate-800">
                    This is a doctor&apos;s note, not a legal e-prescription.
                  </p>

                  <label className="flex min-h-14 items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                    <input type="checkbox" checked={attested} onChange={(event) => setAttested(event.target.checked)} className="mt-1 h-5 w-5" disabled={!isClaimedByMe} />
                    <span>This is my own advice as a medical practitioner. I understand SunoCare AI does not verify registration or generate prescriptions.</span>
                  </label>

                  <label className="flex min-h-14 items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-sm text-sky-950">
                    <input type="checkbox" checked={confirmedInstructions} onChange={(event) => setConfirmedInstructions(event.target.checked)} className="mt-1 h-5 w-5" disabled={!isClaimedByMe || previewedText !== replyText.trim() || (needsTranslation && !previewTranslation)} />
                    <span>I have entered the patient instructions as typed or dictated text, reviewed the preview, and confirm it is ready to send. The attachment itself is not a substitute for these instructions.</span>
                  </label>

                  <div className="sticky bottom-2 z-10 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-lg backdrop-blur">
                    <Button
                      variant="primary"
                      className="min-h-14 w-full"
                      onClick={() => replyMutation.mutate()}
                      loading={replyMutation.isPending}
                      disabled={!attested || (replyNeedsReview && !confirmedInstructions && confirmedReplyDraft !== replyText.trim() && !(previewError && previewedText === replyText.trim())) || !isClaimedByMe || !replyText.trim() || previewMutation.isPending || uploadingFiles || recording || (replyFiles.some((file) => file.kind === "rx_image") && !previewedText)}
                    >
                      <Send className="h-4 w-4" aria-hidden="true" /> {t.detail.send}
                    </Button>
                  </div>

                  {previewError && <Alert variant="warning">{previewError} The original reply will still be sent to the patient. <button type="button" className="ml-2 font-semibold underline" onClick={() => { setConfirmedReplyDraft(replyText.trim()); setConfirmedInstructions(false); }}>Confirm original reply without translation</button></Alert>}
                </CardBody>
              </Card>
            </div>
          </>
        )}
      </div>

      {data && (
        <section className="hidden border-t border-slate-300 pt-5 print:block">
          <h2 className="text-xl font-bold">Doctor&apos;s reply</h2>
          <p className="mt-1 text-sm">Doctor: {fullName}</p>
          <p className="mt-3 whitespace-pre-wrap">{data.doctor_reply_text || "Not stated"}</p>
          {data.doctor_reply_translated && <p className="mt-3 whitespace-pre-wrap">Patient-language translation: {data.doctor_reply_translated}</p>}
          {data.doctor_reply_translation_failed && <p className="mt-2 text-sm">AI translation unavailable; the patient will see the original reply.</p>}
          <p className="mt-3 text-sm">This is a doctor&apos;s note, not a legal e-prescription.</p>
        </section>
      )}
      <Modal open={Boolean(lightboxUrl)} onClose={() => setLightboxUrl(null)} title="Uploaded photo">
        {lightboxUrl && (
          <img
            src={lightboxUrl}
            alt="Patient uploaded medical photo"
            className="max-h-[75vh] w-full rounded-xl object-contain"
          />
        )}
      </Modal>
    </AppShell>
  );
}
