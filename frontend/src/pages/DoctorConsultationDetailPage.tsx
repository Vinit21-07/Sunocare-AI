import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileText,
  HelpCircle,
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
  Input,
  Modal,
  Skeleton,
  useToast,
} from "../components/ui";
import { doctorNavItems } from "../config/navigation";
import { getSymptomLabel } from "../content/intakeTranslations";
import { DictationButton } from "../features/audio/DictationButton";
import { LongVoiceRecorder } from "../features/audio/LongVoiceRecorder";
import { PrescriptionPad } from "../features/doctor/PrescriptionPad";
import { useAuth } from "../features/auth/AuthContext";
import {
  ApiError,
  type ConsultationStatus,
  type ConsultationFileMeta,
  askDoctorQuestion,
  claimConsultation,
  fetchAiStatus,
  fetchDoctorConsultationDetail,
  getDoctorFileUrl,
  replyToConsultation,
  reviewConsultation,
  setDoctorSpeakingLanguage,
  translateText,
  uploadDoctorReplyFile,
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
  if (positiveText) return positiveText;
  return "Not stated";
}

async function compressPrescriptionPhoto(file: File): Promise<Blob> {
  if (file.type === "application/pdf") return file;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not prepare the prescription image.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new Error("Could not compress the prescription image.");
  return blob;
}

export function DoctorConsultationDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [doctorNote, setDoctorNote] = useState("");
  const [replyText, setReplyText] = useState("");
  const [adviceLevel, setAdviceLevel] = useState("not_selected");
  const [followupText, setFollowupText] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [previewTranslation, setPreviewTranslation] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [copiedCase, setCopiedCase] = useState(false);
  const [doctorLanguage, setDoctorLanguage] = useState(() => {
    const saved = window.localStorage.getItem("doctor-speaking-language");
    return saved === "hi-IN" || saved === "mr-IN" ? saved : "en-IN";
  });
  const [attested, setAttested] = useState(false);
  const [pendingVoiceBlob, setPendingVoiceBlob] = useState<Blob | null>(null);
  const [voiceTranscriptOriginal, setVoiceTranscriptOriginal] = useState("");
  const [doctorVoiceStatus, setDoctorVoiceStatus] = useState("idle");
  const [replyFiles, setReplyFiles] = useState<ConsultationFileMeta[]>([]);
  const [fileUploadError, setFileUploadError] = useState<string | null>(null);
  const [isUploadingReplyFile, setIsUploadingReplyFile] = useState(false);
  const [showPrescriptionPad, setShowPrescriptionPad] = useState(false);
  const questionRef = useRef<HTMLInputElement>(null);
  const noteRef = useRef<HTMLTextAreaElement>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const replyFileInputRef = useRef<HTMLInputElement>(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ["doctor", "consultation", id],
    queryFn: () => fetchDoctorConsultationDetail(id!),
    enabled: Boolean(id),
  });

  const aiStatusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: fetchAiStatus,
  });

  useEffect(() => {
    if (data?.doctor_note && !doctorNote) setDoctorNote(data.doctor_note);
    if (data?.doctor_reply_text && !replyText) setReplyText(data.doctor_reply_text);
    if (data?.doctor_advice_level) setAdviceLevel(data.doctor_advice_level);
    if (data?.doctor_followup_text && !followupText) setFollowupText(data.doctor_followup_text);
  }, [data]);

  useEffect(() => {
    window.localStorage.setItem("doctor-speaking-language", doctorLanguage);
    void setDoctorSpeakingLanguage(doctorLanguage).catch(() => undefined);
  }, [doctorLanguage]);

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ["doctor"] });
    await refetch();
  };

  const claimMutation = useMutation({
    mutationFn: () => claimConsultation(id!),
    onSuccess: async () => {
      toast({ title: "Consultation claimed", variant: "success" });
      await invalidateAll();
    },
    onError: (err) => {
      toast({
        title: "Could not claim",
        description: err instanceof ApiError ? err.message : "Already claimed or unavailable.",
        variant: "danger",
      });
    },
  });

  const reviewMutation = useMutation({
    mutationFn: () => reviewConsultation(id!, doctorNote),
    onSuccess: async () => {
      toast({ title: "Saved note and marked reviewed", variant: "success" });
      await invalidateAll();
    },
    onError: (err) => {
      toast({
        title: "Could not save note",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "danger",
      });
    },
  });

  const replyMutation = useMutation({
    mutationFn: async () => {
      const fileIds = [
        ...(data?.files ?? []).filter((file) => file.kind === "rx_voice" || file.kind === "rx_image").map((file) => file.id),
        ...replyFiles.map((file) => file.id),
      ];
      if (pendingVoiceBlob) {
        if (pendingVoiceBlob.size > 8 * 1024 * 1024) {
          throw new Error("Doctor voice message exceeds the 8 MB limit.");
        }
        const voiceFile = await uploadDoctorReplyFile(id!, pendingVoiceBlob, "rx_voice", "doctor-voice.webm");
        fileIds.push(voiceFile.id);
        setReplyFiles((current) => [...current.filter((file) => file.id !== voiceFile.id), voiceFile]);
        setPendingVoiceBlob(null);
      }
      return replyToConsultation(id!, replyText, adviceLevel, followupText, {
        textLanguage: doctorLanguage,
        translatedText: previewTranslation,
        translatedLanguage: previewTranslation ? patientLang : null,
        attested,
        fileIds: [...new Set(fileIds)],
      });
    },
    onSuccess: async () => {
      toast({ title: "Reply sent to patient", variant: "success" });
      await invalidateAll();
    },
    onError: (err) => {
      toast({
        title: "Could not send reply",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "danger",
      });
    },
  });

  const questionMutation = useMutation({
    mutationFn: () => askDoctorQuestion(id!, questionText),
    onSuccess: async () => {
      setQuestionText("");
      toast({ title: "Question sent to patient", variant: "success" });
      await invalidateAll();
    },
    onError: (err) => {
      toast({
        title: "Could not send question",
        description: err instanceof ApiError ? err.message : "Please try again.",
        variant: "danger",
      });
    },
  });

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
    },
    onError: (err) => {
      setPreviewTranslation(null);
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
  const patientLang = data?.patient_language ?? "en-IN";
  const needsTranslation = patientLang !== doctorLanguage;
  const translationConfigured = Boolean(aiStatusQuery.data?.translation_configured);
  const doctorVoiceBusy = ["requesting", "recording", "paused", "processing"].includes(doctorVoiceStatus);
  const isClaimedByMe = data?.doctor_id === user?.id;
  const patientVoiceFile = data?.files?.find((file) => file.kind === "patient_voice");
  const caseFiles = data?.files?.filter((file) => !["patient_voice", "rx_voice", "rx_image"].includes(file.kind)) ?? [];
  const allReplyFiles = Array.from(new Map(
    [...(data?.files ?? []), ...replyFiles]
      .filter((file) => file.kind === "rx_voice" || file.kind === "rx_image")
      .map((file) => [file.id, file])
  ).values());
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

  const handleReplyImage = async (file: File) => {
    setFileUploadError(null);
    if (!isClaimedByMe || !id) {
      setFileUploadError("Claim this consultation before attaching reply files.");
      return;
    }
    const imageCount = allReplyFiles.filter((item) => item.kind === "rx_image").length;
    if (imageCount >= 5 || allReplyFiles.length + (pendingVoiceBlob ? 1 : 0) >= 6) {
      setFileUploadError("A reply can include up to 5 images and 6 files total.");
      return;
    }
    setIsUploadingReplyFile(true);
    try {
      const prepared = await compressPrescriptionPhoto(file);
      if (prepared.size > 5 * 1024 * 1024) throw new Error("Prescription image/PDF must be 5 MB or smaller.");
      const uploaded = await uploadDoctorReplyFile(id, prepared, "rx_image", file.type === "application/pdf" ? file.name : "prescription.jpg");
      setReplyFiles((current) => [...current.filter((item) => item.id !== uploaded.id), uploaded]);
    } catch (error) {
      setFileUploadError(error instanceof Error ? error.message : "Could not upload this file.");
    } finally {
      setIsUploadingReplyFile(false);
      if (replyFileInputRef.current) replyFileInputRef.current.value = "";
    }
  };

  const handlePrescriptionDrawing = async (image: Blob) => {
    if (!id || !isClaimedByMe) return;
    if (allReplyFiles.filter((item) => item.kind === "rx_image").length >= 5 || allReplyFiles.length + (pendingVoiceBlob ? 1 : 0) >= 6) {
      setFileUploadError("A reply can include up to 5 images and 6 files total.");
      return;
    }
    setIsUploadingReplyFile(true);
    setFileUploadError(null);
    try {
      if (image.size > 5 * 1024 * 1024) throw new Error("Drawing must be 5 MB or smaller.");
      const uploaded = await uploadDoctorReplyFile(id, image, "rx_image", "prescription-drawing.png");
      setReplyFiles((current) => [...current, uploaded]);
      setShowPrescriptionPad(false);
    } catch (error) {
      setFileUploadError(error instanceof Error ? error.message : "Could not upload this drawing.");
    } finally {
      setIsUploadingReplyFile(false);
    }
  };

  useEffect(() => {
    if (!needsTranslation || !translationConfigured || !replyText.trim() || data?.status === "replied") return;
    const timer = window.setTimeout(() => previewMutation.mutate(), 500);
    return () => window.clearTimeout(timer);
  }, [data?.status, doctorLanguage, needsTranslation, patientLang, replyText, translationConfigured]);

  const handleCopyPlainText = async () => {
    if (!data) return;
    const text = [
      `SunoCare AI — Case Sheet (Patient-reported, not verified)`,
      `Name: ${about?.preferred_name ?? "Not given"} | Age: ${about?.age_years ?? about?.age_group ?? "Not stated"} | Sex: ${about?.sex ?? "Not stated"}`,
      `Language: ${data.patient_language ?? "Not stated"} | Submitted: ${formatIndiaDateTime(data.submitted_at)}`,
      `Original statement: ${data.transcript_edited ?? data.transcript_original ?? "Not stated"}`,
      `AI translation (EN): ${data.translation_en ?? "Not stated"}`,
      `Symptoms: ${symptoms.length ? symptoms.join(", ") : "Not stated"}`,
      `Medicines: ${medsAllergies?.medicines_status ?? data.medicines_text ?? "Not stated"}`,
      `Allergies: ${medsAllergies?.allergies_status ?? data.allergies_text ?? "Not stated"}`,
    ].join("\n");
    await navigator.clipboard?.writeText(text);
    setCopiedCase(true);
    window.setTimeout(() => setCopiedCase(false), 2000);
  };

  return (
    <AppShell
      pageTitle="Case Sheet"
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
              Back to queue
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
                {copiedCase ? "Copied" : "Copy as plain text"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => window.print()}
                leftIcon={<Printer className="h-4 w-4" />}
              >
                Print case sheet
              </Button>
              <Badge variant={statusVariant[data.status]}>{statusLabel[data.status]}</Badge>
            </div>
          )}
        </div>

        {isLoading && (
          <div className="grid gap-6 lg:grid-cols-2" aria-label="Loading consultation">
            <Skeleton variant="rectangular" className="h-72 rounded-2xl" />
            <Skeleton variant="rectangular" className="h-72 rounded-2xl" />
          </div>
        )}

        {isError && (
          <ErrorState
            title="Could not load consultation"
            message={
              error instanceof ApiError
                ? error.message
                : "This consultation could not be loaded or belongs to another doctor."
            }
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
                    {formatIndiaDateTime(data.submitted_at)}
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
                        Original statement (preserved)
                      </p>
                      <div className="mt-1 rounded-xl border border-ink-200 bg-ink-50/50 p-3.5 text-body text-ink-900 whitespace-pre-wrap">
                        {data.transcript_original?.trim() || "Not stated"}
                      </div>
                    </div>

                    {data.transcript_edited && (
                      <div>
                        <p className="text-caption font-semibold uppercase text-ink-500">
                          Patient-edited text
                        </p>
                        <div className="mt-1 rounded-xl border border-brand-200 bg-brand-50/40 p-3.5 text-body text-ink-900 whitespace-pre-wrap">
                          {data.transcript_edited}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-caption font-semibold uppercase text-ink-500">
                          English translation
                        </p>
                        <AIGeneratedBadge />
                      </div>
                      <div className="mt-1 rounded-xl border border-ink-200 bg-white p-3.5 text-body text-ink-900 whitespace-pre-wrap">
                        {data.translation_en?.trim() || "Not stated (or translation not configured)"}
                      </div>
                    </div>
                  </CardBody>
                </Card>

                <Card>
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

                <Card>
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
                <Card>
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

                <Card>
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

                <Card>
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

            {/* Follow-up Questions, Review Note, and Reply */}
            <div className="grid gap-6 lg:grid-cols-3 print:hidden">
              {/* Follow-up Questions */}
              <Card>
                <CardHeader className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5 text-brand-600" aria-hidden="true" />
                  <h2 className="text-h4 font-semibold text-ink-900">Follow-up questions</h2>
                </CardHeader>
                <CardBody className="space-y-4">
                  {(data.questions?.length ?? 0) > 0 && (
                    <ul className="space-y-2.5 text-small">
                      {data.questions!.map((q) => (
                        <li key={q.id} className="rounded-xl border border-ink-200 bg-ink-50/50 p-3 space-y-1">
                          <p className="font-medium text-ink-900">Q: {q.question_text}</p>
                          <p className="text-ink-700">
                            A: {q.answer_text ?? <span className="italic text-ink-500">Awaiting patient</span>}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}

                  {(data.questions?.length ?? 0) < 5 && (
                    <div className="space-y-2">
                      <Input
                        ref={questionRef}
                        label="Ask the patient a question (max 300 chars)"
                        value={questionText}
                        onChange={(e) => setQuestionText(e.target.value)}
                        maxLength={300}
                        placeholder="e.g. Did the fever start after eating?"
                        disabled={!isClaimedByMe}
                      />
                      <DictationButton
                        field={questionRef}
                        language={doctorLanguage}
                        consultationId={id}
                        mode="doctor"
                        value={questionText}
                        onChange={setQuestionText}
                        disabled={!isClaimedByMe}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={questionMutation.isPending}
                        disabled={!questionText.trim() || !isClaimedByMe}
                        onClick={() => questionMutation.mutate()}
                      >
                        Send question
                      </Button>
                    </div>
                  )}
                </CardBody>
              </Card>

              {/* Review Note */}
              <Card>
                <CardHeader className="flex items-center gap-2">
                  <ClipboardCheck className="h-5 w-5 text-brand-600" aria-hidden="true" />
                  <h2 className="text-h4 font-semibold text-ink-900">Doctor review note</h2>
                </CardHeader>
                <CardBody className="space-y-4">
                  <div className="space-y-2">
                    <label htmlFor="doctor-note" className="text-small font-medium text-ink-800">Clinical note (internal)</label>
                    <textarea
                      ref={noteRef}
                      id="doctor-note"
                      value={doctorNote}
                      onChange={(event) => setDoctorNote(event.target.value)}
                      rows={4}
                      placeholder="Record corrections or observations..."
                      className="w-full rounded-lg border border-ink-300 bg-white px-3.5 py-2.5 text-body text-ink-900"
                      disabled={!isClaimedByMe}
                    />
                    <DictationButton field={noteRef} language={doctorLanguage} consultationId={id} mode="doctor" value={doctorNote} onChange={setDoctorNote} disabled={!isClaimedByMe} />
                    <p className="text-caption text-ink-500">Not shown to the patient. Saving marks as reviewed.</p>
                  </div>
                  <Button
                    variant="secondary"
                    onClick={() => reviewMutation.mutate()}
                    loading={reviewMutation.isPending}
                    disabled={!doctorNote.trim() || !isClaimedByMe}
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Save note + Mark reviewed
                  </Button>
                </CardBody>
              </Card>

              {/* Reply to Patient */}
              <Card>
                <CardHeader className="flex items-center gap-2">
                  <Send className="h-5 w-5 text-brand-600" aria-hidden="true" />
                  <h2 className="text-h4 font-semibold text-ink-900">Reply to patient</h2>
                </CardHeader>
                <CardBody className="space-y-4">
                  {!isClaimedByMe && <Alert variant="info">Claim this consultation before preparing a reply.</Alert>}
                  <div className="space-y-1.5">
                    <label htmlFor="doctor-language" className="text-small font-medium text-ink-800">Your dictation language</label>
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
                    <label htmlFor="advice-level" className="text-small font-medium text-ink-800">
                      Visit advice level
                    </label>
                    <select
                      id="advice-level"
                      value={adviceLevel}
                      onChange={(e) => setAdviceLevel(e.target.value)}
                      className="min-h-[44px] w-full rounded-lg border border-ink-300 bg-white px-3 text-small text-ink-900"
                    >
                      <option value="not_selected">Not selected</option>
                      <option value="come_now">Come in today</option>
                      <option value="visit_within_2_3_days">Visit within 2–3 days</option>
                      <option value="routine">Routine follow-up</option>
                      <option value="emergency_go_now">Go to emergency / hospital now</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label htmlFor="doctor-reply-text" className="text-small font-medium text-ink-800">Your reply text</label>
                    <textarea
                      ref={replyRef}
                      id="doctor-reply-text"
                      value={replyText}
                      onChange={(event) => {
                        setReplyText(event.target.value);
                        setPreviewTranslation(null);
                        setPreviewError(null);
                      }}
                      rows={4}
                      maxLength={4000}
                      placeholder="Write clear guidance in your chosen language..."
                      disabled={!isClaimedByMe}
                      className="w-full rounded-lg border border-ink-300 bg-white px-3.5 py-2.5 text-body text-ink-900"
                    />
                    <DictationButton
                      field={replyRef}
                      language={doctorLanguage}
                      consultationId={id}
                      mode="doctor"
                      value={replyText}
                      onChange={(value) => { setReplyText(value); setPreviewTranslation(null); }}
                      disabled={!isClaimedByMe}
                    />
                  </div>

                  {needsTranslation && translationConfigured && (
                    <div className="space-y-2 rounded-xl border border-brand-200 bg-brand-50/40 p-3">
                      <div className="flex items-center gap-2"><AIGeneratedBadge /><span className="text-small text-ink-700">Translation for the patient ({patientLang}); review and edit before sending.</span></div>
                      {previewTranslation ? (
                        <textarea
                          value={previewTranslation}
                          onChange={(event) => setPreviewTranslation(event.target.value)}
                          rows={3}
                          aria-label="AI-generated translation for patient, editable"
                          className="w-full rounded-lg border border-ink-300 bg-white p-3 text-body text-ink-900"
                        />
                      ) : (
                        <p className="text-small text-ink-700">{previewMutation.isPending ? "Preparing translation preview…" : "A translation preview will appear here."}</p>
                      )}
                      <Button type="button" variant="secondary" size="sm" onClick={() => previewMutation.mutate()} loading={previewMutation.isPending} disabled={!replyText.trim() || !isClaimedByMe}>
                        <Languages className="h-4 w-4" aria-hidden="true" /> Preview translation
                      </Button>
                    </div>
                  )}

                  {isClaimedByMe && (
                    <section className="space-y-3 rounded-2xl border border-sky-100 p-3">
                      <h3 className="text-base font-semibold">Voice message (optional)</h3>
                      <LongVoiceRecorder
                        mode="doctor"
                        language={doctorLanguage}
                        consultationId={id}
                        onTranscriptChange={(original, edited) => {
                          setVoiceTranscriptOriginal(original);
                          setReplyText(edited);
                          setPreviewTranslation(null);
                        }}
                        onFullRecording={setPendingVoiceBlob}
                        onStatus={(recorderStatus) => setDoctorVoiceStatus(recorderStatus.status)}
                      />
                      {voiceTranscriptOriginal && (
                        <details className="rounded-lg bg-slate-50 p-3">
                          <summary className="cursor-pointer font-medium">Doctor voice transcript (original)</summary>
                          <p className="mt-2 whitespace-pre-wrap text-sm">{voiceTranscriptOriginal}</p>
                        </details>
                      )}
                      {pendingVoiceBlob && <p className="text-sm text-emerald-800">Voice message ready ({(pendingVoiceBlob.size / 1024 / 1024).toFixed(2)} MB). It will be uploaded with your reply.</p>}
                    </section>
                  )}

                  {isClaimedByMe && (
                    <section className="space-y-3 rounded-2xl border border-slate-200 p-3">
                      <h3 className="text-base font-semibold">Prescription image (optional)</h3>
                      <p className="text-sm text-slate-600">Upload a photo/PDF or draw on screen. Up to 5 images; 5 MB each.</p>
                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex min-h-12 cursor-pointer items-center rounded-xl border border-slate-300 px-4 font-semibold">
                          {isUploadingReplyFile ? "Preparing…" : "Take photo or choose file"}
                          <input ref={replyFileInputRef} type="file" accept="image/*,application/pdf" capture="environment" className="sr-only" disabled={isUploadingReplyFile || allReplyFiles.filter((file) => file.kind === "rx_image").length >= 5} onChange={(event) => {
                            const file = event.target.files?.[0];
                            if (file) void handleReplyImage(file);
                          }} />
                        </label>
                        <Button type="button" variant="secondary" onClick={() => setShowPrescriptionPad((value) => !value)}>
                          {showPrescriptionPad ? "Close drawing pad" : "Write on screen"}
                        </Button>
                      </div>
                      {showPrescriptionPad && <PrescriptionPad onExport={(image) => void handlePrescriptionDrawing(image)} />}
                      {fileUploadError && <Alert variant="warning">{fileUploadError}</Alert>}
                      {allReplyFiles.filter((file) => file.kind === "rx_image").length > 0 && (
                        <ul className="space-y-1 text-sm" aria-label="Attached prescription images">
                          {allReplyFiles.filter((file) => file.kind === "rx_image").map((file) => <li key={file.id}>{file.mime === "application/pdf" ? "PDF" : "Image"} attached ({Math.ceil(file.size_bytes / 1024)} KB)</li>)}
                        </ul>
                      )}
                    </section>
                  )}

                  <Input
                    label="Follow-up note (optional)"
                    value={followupText}
                    onChange={(e) => setFollowupText(e.target.value)}
                    placeholder="e.g. Bring old blood reports"
                    disabled={!isClaimedByMe}
                  />

                  <p className="rounded-xl bg-slate-100 p-3 text-small text-slate-800">
                    Advice written by your doctor. This app does not create or check medicines.
                  </p>

                  <label className="flex min-h-14 items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                    <input type="checkbox" checked={attested} onChange={(event) => setAttested(event.target.checked)} className="mt-1 h-5 w-5" disabled={!isClaimedByMe} />
                    <span>This is my own advice as a medical practitioner. I understand SunoCare AI does not verify registration or generate prescriptions.</span>
                  </label>

                  <div className="sticky bottom-2 z-10 rounded-xl border border-slate-200 bg-white/95 p-2 shadow-lg backdrop-blur">
                    <Button
                      variant="primary"
                      className="min-h-14 w-full"
                      onClick={() => replyMutation.mutate()}
                      loading={replyMutation.isPending}
                      disabled={!attested || !isClaimedByMe || (!replyText.trim() && allReplyFiles.length === 0 && !pendingVoiceBlob) || doctorVoiceBusy || (needsTranslation && translationConfigured && Boolean(replyText.trim()) && !previewTranslation && !previewError)}
                    >
                      <Send className="h-4 w-4" aria-hidden="true" /> Send reply
                    </Button>
                  </div>

                  {previewError && <Alert variant="warning">{previewError}</Alert>}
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
          {data.doctor_advice_level && <p className="mt-3">Advice level: {data.doctor_advice_level.replace(/_/g, " ")}</p>}
          {data.doctor_followup_text && <p className="mt-2">Follow-up: {data.doctor_followup_text}</p>}
          <p className="mt-3 text-sm">Advice written by your doctor. This app does not create or check medicines.</p>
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
