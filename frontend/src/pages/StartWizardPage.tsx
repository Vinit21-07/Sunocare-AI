import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import clsx from "clsx";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  Edit3,
  FileText,
  HelpCircle,
  Keyboard,
  Mic,
  Printer,
  Send,
  ShieldCheck,
  User,
  Users,
} from "lucide-react";
import { AIGeneratedBadge, Alert, Badge, Button, Card, ListenButton, Textarea } from "../components/ui";
import { intakeEn } from "../content/intake.en";
import { intakeHi } from "../content/intake.hi";
import { intakeMr } from "../content/intake.mr";
import {
  BODY_AREAS,
  DURATION_CHIPS,
  formatAccessCode,
  getSymptomLabel,
  SYMPTOM_OPTIONS,
} from "../content/intakeTranslations";
import { AUDIO_MAX_SECONDS, useAudioRecorder } from "../features/audio/useAudioRecorder";
import { VoiceRecorder } from "../features/audio/VoiceRecorder";
import {
  AboutYouStep,
  FilesAndReadingsStep,
  HealthHistoryStep,
  MedicinesAllergiesStep,
  ProblemDetailsStep,
} from "../features/intake/ClinicalSections";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import {
  ApiError,
  type ConsultationFileMeta,
  type IntakeDetailsData,
  fetchAiStatus,
  fetchAudioLimits,
  fetchLanguages,
  patchIntakeDetails,
  saveIntakeDraft,
  startGuestSession,
  submitIntake,
  transcribeAudio,
  translateText,
  confirmReadback,
} from "../lib/api";

type InputMode = "speak" | "type" | "pictures";

const TOTAL_STEPS = 15;

const SEVERITY_FACES = ["😌", "🙂", "🙂", "😐", "😐", "😕", "😟", "😣", "😖", "😫", "😭"];

export function StartWizardPage() {
  useDocumentMeta({
    title: "Describe Your Problem — SunoCare AI",
    description: "No account or password needed. Describe your symptoms in your preferred language.",
  });

  const [step, setStep] = useState(1);
  const [accessCode, setAccessCode] = useState<string | null>(null);
  const [selectedLang, setSelectedLang] = useState<string>("en-IN");
  const [, setHelperRole] = useState<"self" | "caregiver" | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [, setConsentAccepted] = useState(false);
  const [inputMode, setInputMode] = useState<InputMode | null>(null);

  const [transcriptOriginal, setTranscriptOriginal] = useState("");
  const [transcriptEdited, setTranscriptEdited] = useState("");
  const [translationEn, setTranslationEn] = useState<string | null>(null);
  const [translationProvider, setTranslationProvider] = useState<string | null>(null);
  const [sttMessage, setSttMessage] = useState<string | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const [bodyView, setBodyView] = useState<"front" | "back">("front");
  const [bodyAreas, setBodyAreas] = useState<string[]>([]);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [durationText, setDurationText] = useState("");
  const [severity, setSeverity] = useState<number | null>(null);

  const [aboutYou, setAboutYou] = useState<NonNullable<IntakeDetailsData["about_you"]>>({});
  const [problemDetails, setProblemDetails] = useState<NonNullable<IntakeDetailsData["problem_details"]>>({});
  const [healthHistory, setHealthHistory] = useState<NonNullable<IntakeDetailsData["health_history"]>>({
    conditions: [],
    family_history: [],
  });
  const [medicinesAllergies, setMedicinesAllergies] = useState<
    NonNullable<IntakeDetailsData["medicines_allergies"]>
  >({ medicines: [], allergies: [] });
  const [readings, setReadings] = useState<NonNullable<IntakeDetailsData["readings"]>>({});
  const [uploadedFiles, setUploadedFiles] = useState<ConsultationFileMeta[]>([]);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  // Read-back gate: null = not yet confirmed, true = confirmed by listen, false = skipped explicitly
  const [readbackConfirmed, setReadbackConfirmed] = useState<boolean | null>(null);
  const honeypotRef = useRef<HTMLInputElement>(null);

  const languagesQuery = useQuery({
    queryKey: ["public", "languages"],
    queryFn: fetchLanguages,
  });

  const aiStatusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: fetchAiStatus,
    enabled: Boolean(accessCode),
  });

  const limitsQuery = useQuery({
    queryKey: ["audio", "limits"],
    queryFn: fetchAudioLimits,
    enabled: Boolean(accessCode),
  });

  const recorder = useAudioRecorder(limitsQuery.data?.max_seconds ?? AUDIO_MAX_SECONDS);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, [step]);

  const ensureGuestAndSaveDraft = async (
    patch: Parameters<typeof saveIntakeDraft>[0],
    langOverride?: string
  ) => {
    setErrorMsg(null);
    let code = accessCode;
    if (!code) {
      const started = await startGuestSession(
        langOverride ?? selectedLang,
        honeypotRef.current?.value ?? ""
      );
      code = started.access_code;
      setAccessCode(code);
    }
    await saveIntakeDraft(patch);
  };

  const handleSelectLanguage = async (langCode: string) => {
    try {
      setSelectedLang(langCode);
      await ensureGuestAndSaveDraft({ patient_language: langCode }, langCode);
      setStep(2);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not start session.");
    }
  };

  const handleSelectHelper = async (role: "self" | "caregiver") => {
    try {
      setHelperRole(role);
      await ensureGuestAndSaveDraft({ helper_role: role });
      setStep(3);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not save your choice.");
    }
  };

  const handleAcceptConsent = async () => {
    try {
      setConsentAccepted(true);
      await ensureGuestAndSaveDraft({ consent_accepted: true });
      setStep(4);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not save consent.");
    }
  };

  const handleChooseInputMode = (mode: InputMode) => {
    setInputMode(mode);
    setSttMessage(null);
    if (mode === "pictures") {
      setStep(6);
      return;
    }
    if (mode === "speak" && aiStatusQuery.data?.stt.available === false) {
      setSttMessage("Voice transcription is not configured right now—switched to typing.");
      setInputMode("type");
    }
    setStep(5);
  };

  const handleTranscribeRecording = async () => {
    if (!recorder.audioBlob || isTranscribing) return;
    setIsTranscribing(true);
    setSttMessage(null);
    try {
      const res = await transcribeAudio(recorder.audioBlob, "intake.webm");
      setTranscriptOriginal(res.transcript);
      setTranscriptEdited(res.transcript);
      await ensureGuestAndSaveDraft({
        transcript_original: res.transcript,
        transcript_edited: res.transcript,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === "ai_not_configured") {
        setSttMessage("Voice transcription is not configured—you can type your symptoms below.");
        setInputMode("type");
      } else {
        setSttMessage(err instanceof ApiError ? err.message : "Could not transcribe recording.");
      }
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleSaveStep5AndNext = async () => {
    try {
      await ensureGuestAndSaveDraft({
        transcript_original: transcriptOriginal || transcriptEdited || null,
        transcript_edited: transcriptEdited || null,
      });
      setStep(6);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not save description.");
    }
  };

  const toggleBodyArea = (key: string) => {
    setBodyAreas((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const toggleSymptom = (key: string) => {
    setSymptoms((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSaveBasicSymptomsAndNext = async () => {
    let translatedEn: string | null = translationEn;
    let trProvider: string | null = translationProvider;

    const textToTranslate = (transcriptEdited || transcriptOriginal).trim();
    if (
      textToTranslate &&
      selectedLang !== "en-IN" &&
      aiStatusQuery.data?.translation_configured
    ) {
      try {
        const tr = await translateText({
          text: textToTranslate,
          source_language: selectedLang,
          target_language: "en-IN",
        });
        translatedEn = tr.translated_text;
        trProvider = tr.provider;
        setTranslationEn(translatedEn);
        setTranslationProvider(trProvider);
      } catch {
        // Translation unavailable or failed; continue without blocking submission
      }
    }

    try {
      await ensureGuestAndSaveDraft({
        body_areas: bodyAreas,
        symptoms,
        duration_text: durationText || null,
        severity,
        translation_en: translatedEn,
        translation_provider: trProvider,
      });
      setStep(9);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not save details.");
    }
  };

  const handleSaveSectionAndGo = async (
    patch: Omit<IntakeDetailsData, "schema_version">,
    nextStep: number
  ) => {
    setErrorMsg(null);
    try {
      await ensureGuestAndSaveDraft({});
      await patchIntakeDetails(patch);
      setStep(nextStep);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not save section.");
    }
  };

  const handleSubmitFinal = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await ensureGuestAndSaveDraft({
        body_areas: bodyAreas,
        symptoms,
        duration_text: durationText || null,
        severity,
      });
      const submitted = await submitIntake();
      if (submitted.access_code) {
        setAccessCode(submitted.access_code);
      }
      setStep(15);
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Could not submit your intake.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAsImage = () => {
    if (!accessCode) return;
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#f4f8ff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#1d4ed8";
    ctx.fillRect(0, 0, canvas.width, 72);
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 24px sans-serif";
    ctx.fillText("SunoCare AI — Consultation Code", 32, 46);

    ctx.fillStyle = "#0f172a";
    ctx.font = "bold 52px monospace";
    ctx.fillText(formatAccessCode(accessCode), 150, 190);

    ctx.fillStyle = "#475569";
    ctx.font = "18px sans-serif";
    ctx.fillText("Keep this code. Use it on /track to read your doctor's reply.", 75, 260);
    ctx.fillText("Expires automatically after 72 hours.", 165, 295);

    const link = document.createElement("a");
    link.download = `sunocare-code-${accessCode}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleStartOver = () => {
    setStep(1);
    setAccessCode(null);
    setHelperRole(null);
    setConsentAccepted(false);
    setInputMode(null);
    setTranscriptOriginal("");
    setTranscriptEdited("");
    setTranslationEn(null);
    setBodyAreas([]);
    setSymptoms([]);
    setDurationText("");
    setSeverity(null);
    setErrorMsg(null);
  };

  const formattedCode = formatAccessCode(accessCode);

  return (
    <div className="min-h-screen flex flex-col bg-page-mesh text-ink-900">
      {/* Persistent Emergency Top Strip */}
      <div className="bg-ink-900 px-4 py-2 text-center text-small font-semibold text-white">
        <span className="inline-flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" aria-hidden="true" />
          <span>Emergency? Call 112 now. Do not wait for this form.</span>
        </span>
      </div>

      {/* Wizard Header with Back & Progress Dots */}
      <header className="border-b border-ink-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
          {step > 1 && step < 11 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 text-small font-semibold text-ink-700 hover:bg-ink-100 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back</span>
            </button>
          ) : (
            <Link to="/" className="font-display text-body font-bold text-brand-700">
              SunoCare AI
            </Link>
          )}

          <div className="flex items-center gap-1.5" aria-label={`Step ${step} of ${TOTAL_STEPS}`}>
            {Array.from({ length: TOTAL_STEPS }, (_, idx) => {
              const sNum = idx + 1;
              return (
                <span
                  key={sNum}
                  className={clsx(
                    "h-2 rounded-full transition-all",
                    sNum === step
                      ? "w-6 bg-brand-600"
                      : sNum < step
                        ? "w-2 bg-brand-300"
                        : "w-2 bg-ink-200"
                  )}
                />
              );
            })}
          </div>

          <span className="text-caption font-semibold text-ink-500">
            {step}/{TOTAL_STEPS}
          </span>
        </div>
      </header>

      {/* Honeypot input hidden from real users */}
      <input
        ref={honeypotRef}
        type="text"
        name="website"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        className="hidden"
      />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-8">
        {/* Deterministic emergency rule banner (needs clinician review) */}
        {(symptoms.some((s) =>
          ["chest_pain", "breathless", "fainting", "seizure", "heavy_bleeding"].includes(s)
        ) ||
          (severity !== null && severity >= 8)) && (
          <Alert variant="warning" className="mb-4" aria-live="polite">
            {(selectedLang === "mr-IN"
              ? intakeMr
              : selectedLang === "hi-IN"
              ? intakeHi
              : intakeEn
            ).emergencyBanner}
          </Alert>
        )}

        {/* Section progress + quick Save and send now after minimum */}
        {step >= 4 && step < 14 && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-200 bg-white/90 px-4 py-3">
            <div className="flex flex-wrap gap-1.5">
              {(selectedLang === "mr-IN"
                ? intakeMr
                : selectedLang === "hi-IN"
                ? intakeHi
                : intakeEn
              ).sections.map((sec, idx) => {
                const currentSection =
                  step <= 8 ? 0 : step === 9 ? 1 : step === 10 ? 2 : step === 11 ? 3 : step === 12 ? 4 : 5;
                return (
                  <span
                    key={sec}
                    className={clsx(
                      "rounded-full px-2.5 py-0.5 text-caption font-semibold",
                      idx === currentSection
                        ? "bg-brand-600 text-white"
                        : idx < currentSection
                        ? "bg-brand-100 text-brand-800"
                        : "bg-ink-100 text-ink-500"
                    )}
                  >
                    {sec}
                  </span>
                );
              })}
            </div>
            {Boolean(
              transcriptEdited.trim() ||
                transcriptOriginal.trim() ||
                symptoms.length > 0 ||
                bodyAreas.length > 0
            ) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={isSubmitting}
                onClick={() => void handleSubmitFinal()}
              >
                {
                  (selectedLang === "mr-IN"
                    ? intakeMr
                    : selectedLang === "hi-IN"
                    ? intakeHi
                    : intakeEn
                  ).saveAndSendNow
                }
              </Button>
            )}
          </div>
        )}

        {errorMsg && (
          <Alert variant="danger" title="Something went wrong" className="mb-6">
            {errorMsg}
          </Alert>
        )}

        {/* STEP 1: Language */}
        {step === 1 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="space-y-2">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">
                Choose your language
              </h1>
              <p className="text-body text-ink-600">
                No account or password needed. Tap the language you are most comfortable with.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {(languagesQuery.data ?? []).map((lang) => {
                const enabled = lang.selectable;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    disabled={!enabled}
                    onClick={() => void handleSelectLanguage(lang.code)}
                    className={clsx(
                      "flex min-h-[68px] items-center justify-between rounded-2xl border p-4 text-left transition-all",
                      enabled
                        ? "border-ink-200 bg-white hover:border-brand-500 hover:bg-brand-50/40 cursor-pointer"
                        : "border-ink-200 bg-ink-50 opacity-55 cursor-not-allowed"
                    )}
                  >
                    <div>
                      <p className="text-h4 font-bold text-ink-900">{lang.native_name}</p>
                      <p className="text-small text-ink-600">{lang.english_name}</p>
                    </div>
                    <Badge variant={enabled ? "info" : "neutral"}>
                      {enabled ? "Available" : "Coming soon"}
                    </Badge>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => void handleSelectLanguage("hi-IN")}
                className="flex min-h-[68px] items-center justify-between rounded-2xl border border-dashed border-brand-300 bg-brand-50/40 p-4 text-left hover:bg-brand-50 cursor-pointer sm:col-span-2"
              >
                <div className="flex items-center gap-3">
                  <HelpCircle className="h-6 w-6 text-brand-600 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-small font-bold text-ink-900">Help me choose</p>
                    <p className="text-caption text-ink-600">
                      Starts with Hindi/English—you can also ask clinic staff for help.
                    </p>
                  </div>
                </div>
              </button>
            </div>
          </Card>
        )}

        {/* STEP 2: Who is describing */}
        {step === 2 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <h1 className="font-display text-h1 font-extrabold text-ink-900">
              Who is describing the problem?
            </h1>
            <div className="grid gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => void handleSelectHelper("self")}
                className="flex min-h-[96px] items-center gap-4 rounded-2xl border border-ink-200 bg-white p-5 text-left hover:border-brand-600 hover:bg-brand-50/40 cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <User className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-h4 font-bold text-ink-900">Myself</p>
                  <p className="text-small text-ink-600">I am sharing my own symptoms</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => void handleSelectHelper("caregiver")}
                className="flex min-h-[96px] items-center gap-4 rounded-2xl border border-ink-200 bg-white p-5 text-left hover:border-brand-600 hover:bg-brand-50/40 cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                  <Users className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-h4 font-bold text-ink-900">I am helping someone</p>
                  <p className="text-small text-ink-600">Family member or caregiver</p>
                </div>
              </button>
            </div>
          </Card>
        )}

        {/* STEP 3: Consent */}
        {step === 3 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <ShieldCheck className="h-6 w-6" aria-hidden="true" />
              </span>
              <h1 className="font-display text-h1 font-extrabold text-ink-900">
                Before we begin
              </h1>
            </div>

            <ul className="space-y-3 text-body text-ink-700">
              <li>• We collect only the symptoms you choose to share—no name, phone, or email.</li>
              <li>• Only doctors on SunoCare AI can review your summary.</li>
              <li>• Nothing is stored beyond 72 hours, and voice recordings are never kept.</li>
              <li>• AI transcription and translation may make mistakes—you and your doctor check everything.</li>
            </ul>

            <div>
              <button
                type="button"
                onClick={() => setConsentOpen((o) => !o)}
                className="text-small font-semibold text-brand-700 hover:underline cursor-pointer"
              >
                {consentOpen ? "Hide details" : "Read more"}
              </button>
              {consentOpen && (
                <p className="mt-2 rounded-xl border border-ink-200 bg-ink-50 p-4 text-small text-ink-700">
                  SunoCare AI is a hackathon prototype communication assistant and does not
                  diagnose or prescribe. Your session is identified only by a random 8-character
                  access code that expires automatically after 72 hours.
                </p>
              )}
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void handleAcceptConsent()}
              className="min-h-[56px] w-full text-body"
            >
              I agree
            </Button>
          </Card>
        )}

        {/* STEP 4: How to tell us */}
        {step === 4 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <h1 className="font-display text-h1 font-extrabold text-ink-900">
              How do you want to tell us?
            </h1>
            <div className="grid gap-4">
              <button
                type="button"
                onClick={() => handleChooseInputMode("speak")}
                className="flex min-h-[76px] items-center gap-4 rounded-2xl border border-ink-200 bg-white p-5 text-left hover:border-brand-600 hover:bg-brand-50/40 cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Mic className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-h4 font-bold text-ink-900">Speak (microphone)</p>
                  <p className="text-small text-ink-600">Record a short voice message</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleChooseInputMode("type")}
                className="flex min-h-[76px] items-center gap-4 rounded-2xl border border-ink-200 bg-white p-5 text-left hover:border-brand-600 hover:bg-brand-50/40 cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Keyboard className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-h4 font-bold text-ink-900">Type</p>
                  <p className="text-small text-ink-600">Write your symptoms in your own words</p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => handleChooseInputMode("pictures")}
                className="flex min-h-[76px] items-center gap-4 rounded-2xl border border-ink-200 bg-white p-5 text-left hover:border-brand-600 hover:bg-brand-50/40 cursor-pointer"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-h4 font-bold text-ink-900">Pictures only</p>
                  <p className="text-small text-ink-600">Tap body areas and symptom icons next</p>
                </div>
              </button>
            </div>
          </Card>
        )}

        {/* STEP 5: Speak or Type */}
        {step === 5 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <h1 className="font-display text-h1 font-extrabold text-ink-900">
              {inputMode === "speak" ? "Speak about your symptoms" : "Describe your symptoms"}
            </h1>

            {sttMessage && (
              <Alert variant="warning">{sttMessage}</Alert>
            )}

            {inputMode === "speak" && (
              <div className="space-y-4">
                <div className="flex justify-center">
                  <div
                    aria-hidden="true"
                    className="h-20 w-20 rounded-full bg-gradient-to-br from-brand-500 to-accent-600 shadow-md transition-transform duration-150 motion-reduce:transition-none"
                    style={{ transform: `scale(${1 + Math.min(0.25, recorder.inputLevel * 0.25)})` }}
                  />
                </div>
                <VoiceRecorder recorder={recorder} limitsLoading={limitsQuery.isLoading} />
                {recorder.audioBlob && (
                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    loading={isTranscribing}
                    onClick={() => void handleTranscribeRecording()}
                    className="min-h-[56px] w-full"
                  >
                    Convert voice to text
                  </Button>
                )}
              </div>
            )}

            {(inputMode === "type" || transcriptOriginal || transcriptEdited) && (
              <div className="space-y-3">
                {transcriptOriginal && (
                  <div className="flex items-center gap-2">
                    <AIGeneratedBadge />
                    <span className="text-small font-medium text-ink-700">
                      AI transcript. Please correct mistakes.
                    </span>
                  </div>
                )}
                <Textarea
                  label="Your symptom description"
                  value={transcriptEdited}
                  onChange={(e) => setTranscriptEdited(e.target.value)}
                  rows={5}
                  placeholder="Describe how you feel in your own words..."
                />
              </div>
            )}

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void handleSaveStep5AndNext()}
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 6: Body map */}
        {step === 6 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">
                Where does it hurt?
              </h1>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={bodyView === "front" ? "primary" : "secondary"}
                  onClick={() => setBodyView("front")}
                >
                  Front
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={bodyView === "back" ? "primary" : "secondary"}
                  onClick={() => setBodyView("back")}
                >
                  Back
                </Button>
              </div>
            </div>

            <div className="grid gap-6 sm:grid-cols-2 items-center">
              <svg
                viewBox="0 0 200 280"
                className="mx-auto h-72 w-52 rounded-2xl border border-ink-200 bg-white p-2"
                role="img"
                aria-label={`Interactive ${bodyView} body map`}
              >
                <circle cx="100" cy="30" r="18" fill="#e2e8f0" />
                <rect x="64" y="54" width="72" height="110" rx="14" fill="#e2e8f0" />
                <rect x="34" y="58" width="24" height="96" rx="10" fill="#e2e8f0" />
                <rect x="142" y="58" width="24" height="96" rx="10" fill="#e2e8f0" />
                <rect x="66" y="168" width="30" height="100" rx="10" fill="#e2e8f0" />
                <rect x="104" y="168" width="30" height="100" rx="10" fill="#e2e8f0" />

                {BODY_AREAS.filter((a) => a.view === bodyView).map((area) => {
                  const selected = bodyAreas.includes(area.key);
                  return (
                    <rect
                      key={area.key}
                      x={area.x}
                      y={area.y}
                      width={area.w}
                      height={area.h}
                      rx={8}
                      role="button"
                      tabIndex={0}
                      aria-label={area.label}
                      aria-pressed={selected}
                      onClick={() => toggleBodyArea(area.key)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          toggleBodyArea(area.key);
                        }
                      }}
                      className={clsx(
                        "cursor-pointer transition-colors",
                        selected ? "fill-brand-600/60 stroke-brand-700" : "fill-transparent hover:fill-brand-200/50 stroke-ink-400"
                      )}
                      strokeWidth={1.5}
                    />
                  );
                })}
              </svg>

              <div className="space-y-2">
                <p className="text-small font-semibold text-ink-700">Tap areas ({bodyView}):</p>
                <div className="flex flex-wrap gap-2">
                  {BODY_AREAS.filter((a) => a.view === bodyView).map((area) => {
                    const selected = bodyAreas.includes(area.key);
                    return (
                      <Button
                        key={area.key}
                        type="button"
                        size="sm"
                        variant={selected ? "primary" : "secondary"}
                        onClick={() => toggleBodyArea(area.key)}
                      >
                        {area.label}
                      </Button>
                    );
                  })}
                </div>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => setStep(7)}
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 7: Symptoms */}
        {step === 7 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <h1 className="font-display text-h1 font-extrabold text-ink-900">
              What are you feeling?
            </h1>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {SYMPTOM_OPTIONS.map((opt) => {
                const selected = symptoms.includes(opt.key);
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => toggleSymptom(opt.key)}
                    className={clsx(
                      "flex min-h-[60px] items-center justify-between gap-2 rounded-2xl border px-4 py-3 text-left text-small font-semibold transition-all cursor-pointer",
                      selected
                        ? "border-brand-600 bg-brand-50 text-brand-800 ring-2 ring-brand-600"
                        : "border-ink-200 bg-white text-ink-800 hover:border-brand-300"
                    )}
                  >
                    <span>{getSymptomLabel(opt.key, selectedLang)}</span>
                    {selected && <Check className="h-4 w-4 shrink-0 text-brand-600" />}
                  </button>
                );
              })}
            </div>
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => setStep(8)}
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 8: How long & How bad */}
        {step === 8 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <h1 className="font-display text-h1 font-extrabold text-ink-900">
              How long and how severe?
            </h1>

            <div className="space-y-2">
              <p className="text-small font-semibold text-ink-800">How long has this lasted?</p>
              <div className="flex flex-wrap gap-2">
                {DURATION_CHIPS.map((chip) => (
                  <Button
                    key={chip}
                    type="button"
                    size="sm"
                    variant={durationText === chip ? "primary" : "secondary"}
                    onClick={() => setDurationText(chip)}
                  >
                    {chip}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <label htmlFor="severity-slider" className="text-small font-semibold text-ink-800">
                  How bad does it feel? (0–10)
                </label>
                <span className="font-display text-h3 font-bold text-brand-700">
                  {severity === null ? "Not sure" : `${SEVERITY_FACES[severity]} ${severity}/10`}
                </span>
              </div>
              <input
                id="severity-slider"
                type="range"
                min={0}
                max={10}
                value={severity ?? 0}
                onChange={(e) => setSeverity(Number(e.target.value))}
                className="w-full accent-brand-600 cursor-pointer"
              />
              <Button
                type="button"
                size="sm"
                variant={severity === null ? "primary" : "ghost"}
                onClick={() => setSeverity(null)}
              >
                Not sure
              </Button>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void handleSaveBasicSymptomsAndNext()}
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 9: Section 2 — About you */}
        {step === 9 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">About you</h1>
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep(10)}>
                Skip
              </Button>
            </div>
            <AboutYouStep
              labels={selectedLang === "mr-IN" ? intakeMr : selectedLang === "hi-IN" ? intakeHi : intakeEn}
              value={aboutYou}
              onChange={setAboutYou}
            />
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void handleSaveSectionAndGo({ about_you: aboutYou }, 10)}
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 10: Section 3 — About this problem */}
        {step === 10 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">About this problem</h1>
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep(11)}>
                Skip
              </Button>
            </div>
            <ProblemDetailsStep
              labels={selectedLang === "mr-IN" ? intakeMr : selectedLang === "hi-IN" ? intakeHi : intakeEn}
              value={problemDetails}
              onChange={setProblemDetails}
            />
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void handleSaveSectionAndGo({ problem_details: problemDetails }, 11)}
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 11: Section 4 — Health history */}
        {step === 11 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">Health history</h1>
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep(12)}>
                Skip
              </Button>
            </div>
            <HealthHistoryStep
              labels={selectedLang === "mr-IN" ? intakeMr : selectedLang === "hi-IN" ? intakeHi : intakeEn}
              value={healthHistory}
              sex={aboutYou.sex}
              ageYears={aboutYou.age_years}
              onChange={setHealthHistory}
            />
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void handleSaveSectionAndGo({ health_history: healthHistory }, 12)}
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 12: Section 5 — Medicines & allergies */}
        {step === 12 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">
                Medicines &amp; allergies
              </h1>
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep(13)}>
                Skip
              </Button>
            </div>
            <MedicinesAllergiesStep
              labels={selectedLang === "mr-IN" ? intakeMr : selectedLang === "hi-IN" ? intakeHi : intakeEn}
              value={medicinesAllergies}
              onChange={setMedicinesAllergies}
            />
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() =>
                void handleSaveSectionAndGo({ medicines_allergies: medicinesAllergies }, 13)
              }
              className="min-h-[56px] w-full"
            >
              Continue
            </Button>
          </Card>
        )}

        {/* STEP 13: Section 6 — Reports & readings */}
        {step === 13 && (
          <Card className="p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">
                Reports &amp; readings
              </h1>
              <Button type="button" variant="ghost" size="sm" onClick={() => setStep(14)}>
                Skip
              </Button>
            </div>
            <FilesAndReadingsStep
              labels={selectedLang === "mr-IN" ? intakeMr : selectedLang === "hi-IN" ? intakeHi : intakeEn}
              files={uploadedFiles}
              onFilesChange={setUploadedFiles}
              readings={readings}
              onReadingsChange={setReadings}
              onEnsureDraft={() => ensureGuestAndSaveDraft({})}
            />
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={() => void handleSaveSectionAndGo({ readings }, 14)}
              className="min-h-[56px] w-full"
            >
              Review summary
            </Button>
          </Card>
        )}

        {/* STEP 14: Review & Send */}
        {step === 14 && (() => {
          // Build spoken summary ONLY from patient-entered text and label maps — never add or interpret.
          const spokenParts: string[] = [];
          const complaint = transcriptEdited || transcriptOriginal;
          if (complaint?.trim()) spokenParts.push(complaint.trim());
          if (symptoms.length > 0)
            spokenParts.push(
              `Symptoms: ${symptoms.map((s) => getSymptomLabel(s, selectedLang)).join(", ")}.`
            );
          if (bodyAreas.length > 0)
            spokenParts.push(`Body areas: ${bodyAreas.map((a) => a.replace(/_/g, " ")).join(", ")}.`);
          if (aboutYou.preferred_name) spokenParts.push(`Name: ${aboutYou.preferred_name}.`);
          const spokenSummary = spokenParts.join(" ") || "No description entered.";
          const ttsConfigured = Boolean(aiStatusQuery.data?.tts_configured);
          const canSend = readbackConfirmed !== null;

          return (
            <Card className="p-6 sm:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="font-display text-h1 font-extrabold text-ink-900">
                  Review before sending
                </h1>
                <Badge variant="info">Patient-reported</Badge>
              </div>

              {/* Read-back section */}
              <div className="rounded-2xl border-2 border-brand-200 bg-brand-50/60 p-5 space-y-4">
                <p className="text-small font-semibold text-ink-900">
                  Listen to your summary before sending
                </p>
                <ListenButton
                  text={spokenSummary}
                  language={selectedLang}
                  ttsConfigured={ttsConfigured}
                  label="Listen to your summary"
                  showPaceSelector={true}
                />
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      setReadbackConfirmed(true);
                      try { await confirmReadback(); } catch { /* non-blocking */ }
                    }}
                    className={clsx(
                      "min-h-[48px] flex-1 rounded-2xl border-2 px-4 py-3 text-small font-bold transition-all cursor-pointer",
                      readbackConfirmed === true
                        ? "border-success-600 bg-success-50 text-success-800"
                        : "border-brand-300 bg-white text-ink-900 hover:border-brand-500"
                    )}
                    aria-pressed={readbackConfirmed === true}
                  >
                    {readbackConfirmed === true ? "✓ This is correct" : "Yes, this is correct"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(5)}
                    className="min-h-[48px] flex-1 rounded-2xl border-2 border-danger-200 bg-white px-4 py-3 text-small font-bold text-danger-700 hover:border-danger-400 cursor-pointer"
                  >
                    Something is wrong — go back
                  </button>
                </div>
                {readbackConfirmed === null && (
                  <label className="flex items-start gap-3 text-small text-ink-700 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 rounded border-ink-300 text-brand-600 cursor-pointer"
                      onChange={(e) => {
                        if (e.target.checked) setReadbackConfirmed(false);
                        else setReadbackConfirmed(null);
                      }}
                      checked={readbackConfirmed === false}
                    />
                    <span>I will send without listening</span>
                  </label>
                )}
              </div>

              <div className="space-y-4 rounded-2xl border border-ink-200 bg-ink-50/50 p-5 text-small">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink-900">Your words ({selectedLang})</p>
                    <p className="text-ink-700">
                      {transcriptEdited || transcriptOriginal || "not stated"}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setStep(5)}>
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>

                {translationEn && (
                  <div className="rounded-xl border border-info-200 bg-info-50 p-3 space-y-1">
                    <AIGeneratedBadge />
                    <p className="text-caption font-semibold text-info-800">
                      AI-generated translation, may contain errors
                    </p>
                    <p className="text-ink-900">{translationEn}</p>
                  </div>
                )}

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink-900">Symptoms &amp; body areas</p>
                    <p className="text-ink-700">
                      Symptoms: {symptoms.length ? symptoms.join(", ") : "not stated"} | Body:{" "}
                      {bodyAreas.length ? bodyAreas.join(", ") : "not stated"}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setStep(7)}>
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-ink-900">
                      Clinical details (about you, history, medicines, reports, readings)
                    </p>
                    <p className="text-ink-700">
                      Name: {aboutYou.preferred_name || "not stated"} | Conditions:{" "}
                      {healthHistory.conditions_status === "none"
                        ? "None"
                        : healthHistory.conditions?.length
                        ? healthHistory.conditions.join(", ")
                        : "not stated"}{" "}
                      | Medicines: {medicinesAllergies.medicines_status || "not stated"} | Allergies:{" "}
                      {medicinesAllergies.allergies_status || "not stated"} | Files:{" "}
                      {uploadedFiles.length}
                    </p>
                  </div>
                  <Button type="button" size="sm" variant="ghost" onClick={() => setStep(9)}>
                    <Edit3 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>

              <Button
                type="button"
                variant="primary"
                size="lg"
                loading={isSubmitting}
                disabled={!canSend}
                onClick={() => void handleSubmitFinal()}
                leftIcon={<Send className="h-5 w-5" aria-hidden="true" />}
                className="min-h-[56px] w-full text-body"
              >
                Send to the doctor
              </Button>
              {!canSend && (
                <p className="text-caption text-ink-500 text-center">
                  Please listen to your summary or tick "I will send without listening" to continue.
                </p>
              )}
            </Card>
          );
        })()}

        {/* STEP 15: Done */}
        {step === 15 && (
          <Card className="p-6 sm:p-8 text-center space-y-6">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-success-100 text-success-700">
              <Check className="h-7 w-7" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-h1 font-extrabold text-ink-900">
                Sent to the doctor
              </h1>
              <p className="text-body text-ink-600">
                Keep this code. Use it on the Check reply page to see the doctor&apos;s answer.
              </p>
            </div>

            <div className="mx-auto max-w-sm rounded-2xl border-2 border-brand-300 bg-brand-50/70 px-6 py-5">
              <p className="font-mono text-display font-extrabold tracking-widest text-brand-800">
                {formattedCode}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  if (formattedCode && navigator.clipboard) {
                    void navigator.clipboard.writeText(formattedCode);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }
                }}
                leftIcon={<Copy className="h-4 w-4" aria-hidden="true" />}
              >
                {copied ? "Copied" : "Copy code"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={() => window.print()}
                leftIcon={<Printer className="h-4 w-4" aria-hidden="true" />}
              >
                Print
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleSaveAsImage}
                leftIcon={<Download className="h-4 w-4" aria-hidden="true" />}
              >
                Save as image
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link to="/track">
                <Button variant="primary" size="lg">
                  Check reply
                </Button>
              </Link>
              <Button type="button" variant="ghost" onClick={handleStartOver}>
                Start over
              </Button>
            </div>
          </Card>
        )}
      </main>
    </div>
  );
}
