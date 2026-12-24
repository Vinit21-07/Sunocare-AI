import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, PhoneCall } from "lucide-react";
import { Link } from "react-router-dom";
import { AIGeneratedBadge, Alert, Button, Card, CardBody, Input, ListenButton } from "../components/ui";
import { PageContainer, PublicLayout } from "../components/layout";
import { intakeEn, type IntakeLabelSet } from "../content/intake.en";
import { intakeHi } from "../content/intake.hi";
import { intakeMr } from "../content/intake.mr";
import {
  BODY_AREAS,
  DURATION_CHIPS,
  SYMPTOM_OPTIONS,
  formatAccessCode,
} from "../content/intakeTranslations";
import { DictationButton } from "../features/audio/DictationButton";
import { LongVoiceRecorder } from "../features/audio/LongVoiceRecorder";
import type { ChunkRecorderStatus } from "../features/audio/useChunkedRecorder";
import {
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
  confirmReadback,
  fetchAiStatus,
  fetchIntakeFiles,
  patchIntakeDetails,
  saveIntakeDraft,
  startGuestSession,
  submitIntake,
  translateText,
  uploadPatientVoice,
} from "../lib/api";

type AgeGroup = NonNullable<NonNullable<IntakeDetailsData["about_you"]>["age_group"]>;

const LANGUAGE_OPTIONS = [
  { code: "en-IN", name: "English", native: "English" },
  { code: "hi-IN", name: "Hindi", native: "हिन्दी" },
  { code: "mr-IN", name: "Marathi", native: "मराठी" },
];

const AGE_GROUPS: Array<{ value: AgeGroup; label: string }> = [
  { value: "child_0_12", label: "0–12" },
  { value: "teen_13_17", label: "13–17" },
  { value: "adult_18_44", label: "18–44" },
  { value: "middle_45_64", label: "45–64" },
  { value: "senior_65_plus", label: "65+" },
  { value: "prefer_not_to_say", label: "Prefer not to say" },
];

const ageGroupLabels = Object.fromEntries(AGE_GROUPS.map(({ value, label }) => [value, label])) as Record<AgeGroup, string>;

function labelsForLanguage(language: string): IntakeLabelSet {
  if (language === "hi-IN") return intakeHi;
  if (language === "mr-IN") return intakeMr;
  return intakeEn;
}

function isPregnancyQuestionRelevant(aboutYou: NonNullable<IntakeDetailsData["about_you"]>): boolean {
  if (aboutYou.sex !== "female") return false;
  if (aboutYou.age_years !== null && aboutYou.age_years !== undefined) {
    return aboutYou.age_years >= 12 && aboutYou.age_years <= 55;
  }
  return aboutYou.age_group === "teen_13_17" || aboutYou.age_group === "adult_18_44";
}

export function SimpleStartWizardPage() {
  useDocumentMeta({
    title: "Start a consultation — SunoCare AI",
    description: "Speak in your own words, review the details, and send them to a doctor.",
  });

  const [step, setStep] = useState(1);
  const [selectedLanguage, setSelectedLanguage] = useState("en-IN");
  const [helpingSomeone, setHelpingSomeone] = useState(false);
  const [accessCode, setAccessCode] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [listenConsent, setListenConsent] = useState(false);
  const [transcriptOriginal, setTranscriptOriginal] = useState("");
  const [transcriptEdited, setTranscriptEdited] = useState("");
  const [voiceStatus, setVoiceStatus] = useState<ChunkRecorderStatus>("idle");
  const [translationEn, setTranslationEn] = useState<string | null>(null);
  const [translationProvider, setTranslationProvider] = useState<string | null>(null);
  const [translationLoading, setTranslationLoading] = useState(false);
  const [translationAttempted, setTranslationAttempted] = useState(false);
  const [typeInstead, setTypeInstead] = useState(false);
  const [patientFullRecording, setPatientFullRecording] = useState<Blob | null>(null);
  const [voiceUploaded, setVoiceUploaded] = useState(false);
  const [sendWithoutVoice, setSendWithoutVoice] = useState(false);
  const [aboutYou, setAboutYou] = useState<NonNullable<IntakeDetailsData["about_you"]>>({});
  const [allergyChoice, setAllergyChoice] = useState<"" | "none" | "not_sure" | "yes">("");
  const [allergyDetails, setAllergyDetails] = useState("");
  const [pregnancyAnswer, setPregnancyAnswer] = useState("");
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [bodyAreas, setBodyAreas] = useState<string[]>([]);
  const [durationText, setDurationText] = useState("");
  const [severity, setSeverity] = useState<number | null>(null);
  const [problemDetails, setProblemDetails] = useState<NonNullable<IntakeDetailsData["problem_details"]>>({});
  const [healthHistory, setHealthHistory] = useState<NonNullable<IntakeDetailsData["health_history"]>>({
    conditions: [],
    family_history: [],
  });
  const [medicinesAllergies, setMedicinesAllergies] = useState<NonNullable<IntakeDetailsData["medicines_allergies"]>>({
    medicines: [],
    allergies: [],
  });
  const [readings, setReadings] = useState<NonNullable<IntakeDetailsData["readings"]>>({});
  const [uploadedFiles, setUploadedFiles] = useState<ConsultationFileMeta[]>([]);
  const [detailedOpen, setDetailedOpen] = useState(import.meta.env.VITE_INTAKE_DETAILED_FORM === "true");
  const [frontBody, setFrontBody] = useState(true);
  const [heardReadback, setHeardReadback] = useState(false);
  const [confirmReadbackGate, setConfirmReadbackGate] = useState(false);
  const [sendWithoutListening, setSendWithoutListening] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [translationError, setTranslationError] = useState(false);
  const allergyFieldRef = useRef<HTMLTextAreaElement>(null);

  const labels = labelsForLanguage(selectedLanguage);
  const aiStatus = fetchAiStatus;
  const [ttsConfigured, setTtsConfigured] = useState(false);
  const [translationConfigured, setTranslationConfigured] = useState(false);

  useEffect(() => {
    void aiStatus().then((status) => {
      setTtsConfigured(status.tts_configured);
      setTranslationConfigured(status.translation_configured);
    }).catch(() => undefined);
  }, [aiStatus]);

  useEffect(() => {
    if (sessionReady) {
      void fetchIntakeFiles().then(setUploadedFiles).catch(() => undefined);
    }
  }, [sessionReady]);

  useEffect(() => {
    if (!sessionReady || step !== 3 || (!transcriptOriginal && !transcriptEdited)) return;
    const timer = window.setTimeout(() => {
      void saveIntakeDraft({
        transcript_original: transcriptOriginal,
        transcript_edited: transcriptEdited,
      }).catch(() => setErrorMessage("Your words could not be autosaved. Please check your connection."));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [sessionReady, step, transcriptEdited, transcriptOriginal]);

  useEffect(() => {
    if (!sessionReady || step !== 4) return;
    const timer = window.setTimeout(() => {
      const combined = allergyChoice === "none"
        ? "None"
        : allergyChoice === "not_sure"
          ? "Not sure"
          : allergyChoice === "yes"
            ? allergyDetails.trim()
            : null;
      const pregnancy = pregnancyAnswer === "yes"
        ? "pregnant"
        : pregnancyAnswer === "no"
          ? "neither"
          : pregnancyAnswer === "prefer_not_to_say"
            ? "prefer_not_to_say"
            : null;
      void Promise.all([
        patchIntakeDetails({
          about_you: aboutYou,
          ...(isPregnancyQuestionRelevant(aboutYou) && pregnancy
            ? { health_history: { ...healthHistory, pregnancy_status: pregnancy } }
            : {}),
        }),
        saveIntakeDraft({
          allergies_text: combined,
          medicines_text: combined,
        }),
      ]).catch(() => setErrorMessage("Your details could not be autosaved. Please check your connection."));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [aboutYou, allergyChoice, allergyDetails, healthHistory, pregnancyAnswer, sessionReady, step]);

  useEffect(() => {
    if (!sessionReady || step !== 5) return;
    const timer = window.setTimeout(() => {
      void Promise.all([
        saveIntakeDraft({ symptoms, body_areas: bodyAreas, duration_text: durationText || null, severity }),
        patchIntakeDetails({ problem_details: problemDetails, health_history: healthHistory, medicines_allergies: medicinesAllergies, readings }),
      ]).catch(() => setErrorMessage("Optional details could not be autosaved."));
    }, 450);
    return () => window.clearTimeout(timer);
  }, [bodyAreas, durationText, healthHistory, medicinesAllergies, problemDetails, readings, sessionReady, severity, step, symptoms]);

  useEffect(() => {
    if (step !== 5 || !translationConfigured || selectedLanguage === "en-IN" || !transcriptOriginal.trim() || translationAttempted) return;
    setTranslationAttempted(true);
    setTranslationLoading(true);
    void translateText({ text: transcriptOriginal, source_language: selectedLanguage, target_language: "en-IN" })
      .then((response) => {
        setTranslationEn(response.translated_text);
        setTranslationProvider(response.provider);
        void saveIntakeDraft({ translation_en: response.translated_text, translation_provider: response.provider });
      })
      .catch(() => setTranslationError(true))
      .finally(() => setTranslationLoading(false));
  }, [selectedLanguage, step, transcriptOriginal, translationAttempted, translationConfigured]);

  const beginSession = async (language: string) => {
    setErrorMessage(null);
    try {
      if (sessionReady) {
        setSelectedLanguage(language);
        await saveIntakeDraft({ patient_language: language, helper_role: helpingSomeone ? "caregiver" : "self" });
        setStep(2);
        return;
      }
      const started = await startGuestSession(language);
      setSelectedLanguage(language);
      setAccessCode(started.access_code);
      setSessionReady(true);
      await saveIntakeDraft({
        patient_language: language,
        helper_role: helpingSomeone ? "caregiver" : "self",
      });
      setStep(2);
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : "Could not start your consultation.");
    }
  };

  const saveConsent = async () => {
    if (!consentAccepted) return;
    setErrorMessage(null);
    try {
      await saveIntakeDraft({ consent_accepted: true, voice_listen_consent: listenConsent });
      setStep(3);
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : "Could not save your consent.");
    }
  };

  const updateTranscript = (original: string, edited: string) => {
    setTranscriptOriginal(original);
    setTranscriptEdited(edited);
  };

  const voiceSessionBusy = ["requesting", "recording", "paused", "processing"].includes(voiceStatus);

  const continueFromSpeak = async () => {
    if (voiceSessionBusy) {
      setErrorMessage("Finish your recording and wait for its parts to process before continuing.");
      return;
    }
    if (!transcriptOriginal.trim() && !transcriptEdited.trim()) {
      setErrorMessage("Please speak or type a few words before continuing.");
      return;
    }
    try {
      const original = transcriptOriginal.trim() ? transcriptOriginal : transcriptEdited;
      await saveIntakeDraft({ transcript_original: original, transcript_edited: transcriptEdited });
      setTranscriptOriginal(original);
      setErrorMessage(null);
      setStep(4);
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : "Could not save your words.");
    }
  };

  const basicDetailsComplete = allergyChoice !== "yes" || allergyDetails.trim().length > 0;

  const continueFromDetails = async () => {
    if (!basicDetailsComplete) {
      setErrorMessage("Please describe the allergies or medicines you take.");
      return;
    }
    if (isPregnancyQuestionRelevant(aboutYou) && pregnancyAnswer) {
      setHealthHistory({
        ...healthHistory,
        pregnancy_status: pregnancyAnswer === "yes"
          ? "pregnant"
          : pregnancyAnswer === "no"
            ? "neither"
            : "prefer_not_to_say",
      });
    }
    setErrorMessage(null);
    setStep(5);
    setTranslationAttempted(false);
  };

  const toggleItem = (items: string[], key: string, setItems: (next: string[]) => void) => {
    setItems(items.includes(key) ? items.filter((item) => item !== key) : [...items, key]);
  };

  const readbackText = [
    transcriptEdited.trim(),
    `Name: ${aboutYou.preferred_name || "Not stated"}`,
    `Age: ${aboutYou.age_years ?? (aboutYou.age_group ? ageGroupLabels[aboutYou.age_group] : "Not stated")}`,
    `Sex: ${aboutYou.sex || "Not stated"}`,
    `Weight: ${aboutYou.weight_kg ? `${aboutYou.weight_kg} kg` : "Not stated"}`,
    `Allergies or medicines: ${allergyChoice === "none" ? "None" : allergyChoice === "not_sure" ? "Not sure" : allergyChoice === "yes" ? allergyDetails : "Not stated"}`,
  ].join(". ");

  const handleSend = async () => {
    if (isSubmitting || (!confirmReadbackGate && !sendWithoutListening)) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const original = transcriptOriginal.trim() ? transcriptOriginal : transcriptEdited;
      if (confirmReadbackGate) await confirmReadback();
      if (listenConsent && patientFullRecording && !voiceUploaded && !sendWithoutVoice) {
        await uploadPatientVoice(patientFullRecording);
        setVoiceUploaded(true);
      }
      const pregnancy = pregnancyAnswer === "yes"
        ? "pregnant"
        : pregnancyAnswer === "no"
          ? "neither"
          : pregnancyAnswer === "prefer_not_to_say"
            ? "prefer_not_to_say"
            : null;
      await patchIntakeDetails({
        about_you: aboutYou,
        problem_details: problemDetails,
        health_history: {
          ...healthHistory,
          ...(isPregnancyQuestionRelevant(aboutYou) && pregnancy ? { pregnancy_status: pregnancy } : {}),
        },
        medicines_allergies: medicinesAllergies,
        readings,
      });
      await saveIntakeDraft({
        transcript_original: original,
        transcript_edited: transcriptEdited,
        translation_en: translationEn,
        translation_provider: translationProvider,
        symptoms,
        body_areas: bodyAreas,
        duration_text: durationText || null,
        severity,
        allergies_text: allergyChoice === "none" ? "None" : allergyChoice === "not_sure" ? "Not sure" : allergyDetails,
        medicines_text: allergyChoice === "none" ? "None" : allergyChoice === "not_sure" ? "Not sure" : allergyDetails,
      });
      const submitted = await submitIntake();
      setAccessCode(submitted.access_code ?? accessCode);
      setStep(6);
    } catch (error) {
      setErrorMessage(error instanceof ApiError ? error.message : "Could not send your consultation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const ageDisplay = aboutYou.age_years ?? (aboutYou.age_group ? ageGroupLabels[aboutYou.age_group] : "Not stated");
  const sexDisplay = aboutYou.sex ? aboutYou.sex.replace(/_/g, " ") : "Not stated";

  return (
    <PublicLayout breadcrumbLabel="Start">
      <PageContainer maxWidth="md" className="py-6 sm:py-10">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link to="/" className="text-lg font-bold text-brand-700">SunoCare AI</Link>
          {step < 6 && <span className="text-sm font-semibold text-slate-500">Step {step} of 5</span>}
        </div>
        <Alert variant="warning" className="mb-5">
          <div className="flex flex-wrap items-center gap-2">
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <strong>Emergency? <a href="tel:112" className="underline">Call 112 now.</a></strong>
            <span>This app does not diagnose or prescribe.</span>
          </div>
        </Alert>
        {errorMessage && <Alert variant="danger" className="mb-5">{errorMessage}</Alert>}

        {step === 1 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-6 p-5 sm:p-8">
              <h1 className="text-3xl font-bold text-slate-900">Choose your language</h1>
              <div className="grid gap-3 sm:grid-cols-3">
                {LANGUAGE_OPTIONS.map((language) => (
                  <button key={language.code} type="button" onClick={() => setSelectedLanguage(language.code)}
                    className={`min-h-20 rounded-2xl border-2 p-4 text-left ${selectedLanguage === language.code ? "border-sky-700 bg-sky-50" : "border-slate-200 bg-white"}`}>
                    <span className="block text-xl font-bold">{language.native}</span>
                    <span className="text-sm text-slate-600">{language.name}</span>
                  </button>
                ))}
              </div>
              <label className="flex min-h-14 items-center gap-3 rounded-2xl border border-slate-200 p-4 text-base font-medium">
                <input type="checkbox" checked={helpingSomeone} onChange={(event) => setHelpingSomeone(event.target.checked)} className="h-5 w-5" />
                I am helping someone
              </label>
              <Button size="lg" className="min-h-14 w-full" onClick={() => void beginSession(selectedLanguage)}>
                Continue <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 2 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-6 p-5 sm:p-8">
              <button type="button" onClick={() => setStep(1)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> Back</button>
              <h1 className="text-3xl font-bold text-slate-900">Before you begin</h1>
              <p className="text-lg leading-8 text-slate-700">Your words and details will be shared with a doctor so they can understand what you told us. SunoCare AI does not diagnose or prescribe. You can stop at any time.</p>
              <label className="flex min-h-14 items-start gap-3 rounded-2xl border border-slate-200 p-4 text-base">
                <input type="checkbox" checked={consentAccepted} onChange={(event) => setConsentAccepted(event.target.checked)} className="mt-1 h-5 w-5" />
                <span>I understand and agree to share this information with a doctor.</span>
              </label>
              <label className="flex min-h-14 items-start gap-3 rounded-2xl border border-slate-200 p-4 text-base">
                <input type="checkbox" checked={listenConsent} onChange={(event) => setListenConsent(event.target.checked)} className="mt-1 h-5 w-5" />
                <span>Let the doctor listen to my recording (deleted after 72 hours). <span className="block text-sm text-slate-600">Optional. Off unless you choose it.</span></span>
              </label>
              <Button size="lg" disabled={!consentAccepted} className="min-h-14 w-full" onClick={() => void saveConsent()}>
                Continue <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 3 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-4 sm:p-7">
              <button type="button" onClick={() => setStep(2)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> Back</button>
              <h1 className="text-3xl font-bold text-slate-900">Tell us in your own words</h1>
              <LongVoiceRecorder
                mode="patient"
                language={selectedLanguage}
                retainAudio={listenConsent}
                onTranscriptChange={updateTranscript}
                onFullRecording={setPatientFullRecording}
                onTypeInstead={() => setTypeInstead(true)}
                onStatus={(update) => setVoiceStatus(update.status)}
              />
              {typeInstead && (
                <div className="space-y-2">
                  <label htmlFor="type-problem" className="font-semibold">Type your words instead</label>
                  <textarea id="type-problem" rows={5} value={transcriptEdited} onChange={(event) => setTranscriptEdited(event.target.value)} className="w-full rounded-2xl border border-slate-300 p-4" />
                </div>
              )}
              {voiceSessionBusy && <p className="text-center text-sm text-slate-600">Finish the recording and wait for processing before continuing.</p>}
              <Button size="lg" className="min-h-14 w-full" disabled={voiceSessionBusy} onClick={() => void continueFromSpeak()}>
                Continue to basic details <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
              {accessCode && <p className="text-center text-sm text-slate-500">Your draft is saved automatically.</p>}
            </CardBody>
          </Card>
        )}

        {step === 4 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-5 sm:p-8">
              <button type="button" onClick={() => setStep(3)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> Back</button>
              <h1 className="text-3xl font-bold text-slate-900">A few basic details</h1>
              <Input label="Preferred name (optional)" value={aboutYou.preferred_name ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, preferred_name: event.target.value || null })} />
              <div className="space-y-2">
                <Input id="age-years" label="Age (optional)" type="number" min={0} max={120} value={aboutYou.age_years ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, age_years: event.target.value ? Number(event.target.value) : null, age_group: null })} placeholder="Enter age or choose an age group" />
                <div className="flex flex-wrap gap-2">
                  {AGE_GROUPS.map((group) => (
                    <button key={group.value} type="button" aria-pressed={aboutYou.age_group === group.value} onClick={() => setAboutYou({ ...aboutYou, age_years: null, age_group: group.value })} className={`min-h-11 rounded-full border px-4 ${aboutYou.age_group === group.value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {group.label}
                    </button>
                  ))}
                </div>
              </div>
              <fieldset className="space-y-2">
                <legend className="font-semibold">Sex (optional)</legend>
                <div className="flex flex-wrap gap-2">
                  {[["female", "Female"], ["male", "Male"], ["other", "Other"], ["prefer_not_to_say", "Prefer not to say"]].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={aboutYou.sex === value} onClick={() => setAboutYou({ ...aboutYou, sex: value as NonNullable<typeof aboutYou.sex> })} className={`min-h-11 rounded-full border px-4 ${aboutYou.sex === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Input label="Weight in kg (optional)" type="number" min={1} max={350} value={aboutYou.weight_kg ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, weight_kg: event.target.value ? Number(event.target.value) : null })} />
              <label className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 p-3">
                <input type="checkbox" checked={Boolean(aboutYou.callback_consent)} onChange={(event) => setAboutYou({ ...aboutYou, callback_consent: event.target.checked, callback_phone: event.target.checked ? aboutYou.callback_phone : null })} className="h-5 w-5" />
                Doctor may call me
              </label>
              {aboutYou.callback_consent && <Input label="Callback phone (optional)" type="tel" value={aboutYou.callback_phone ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, callback_phone: event.target.value || null })} placeholder="10-digit Indian mobile number" />}

              <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <legend className="px-1 font-semibold">Allergies or medicines you take (optional)</legend>
                <div className="flex flex-wrap gap-2">
                  {[["none", "None"], ["not_sure", "Not sure"], ["yes", "Yes"]].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={allergyChoice === value} onClick={() => setAllergyChoice(value as typeof allergyChoice)} className={`min-h-11 rounded-full border px-5 ${allergyChoice === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                {allergyChoice === "yes" && (
                  <div className="space-y-2">
                    <label htmlFor="allergy-details" className="block text-sm font-medium">What should the doctor know?</label>
                    <textarea ref={allergyFieldRef} id="allergy-details" rows={3} value={allergyDetails} onChange={(event) => setAllergyDetails(event.target.value)} className="w-full rounded-xl border border-slate-300 p-3" />
                    <DictationButton field={allergyFieldRef} language={selectedLanguage} value={allergyDetails} onChange={setAllergyDetails} />
                  </div>
                )}
              </fieldset>

              {isPregnancyQuestionRelevant(aboutYou) && (
                <fieldset className="space-y-2 rounded-2xl border border-slate-200 p-4">
                  <legend className="font-semibold">Are you pregnant or breastfeeding? (optional)</legend>
                  <div className="flex flex-wrap gap-2">
                    {[["yes", "Yes"], ["no", "No"], ["prefer_not_to_say", "Prefer not to say"]].map(([value, label]) => (
                      <button key={value} type="button" aria-pressed={pregnancyAnswer === value} onClick={() => setPregnancyAnswer(value)} className={`min-h-11 rounded-full border px-4 ${pregnancyAnswer === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                        {label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}
              <Button size="lg" className="min-h-14 w-full" onClick={() => void continueFromDetails()}>
                Review <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 5 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-5 sm:p-8">
              <button type="button" onClick={() => setStep(4)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> Back</button>
              <h1 className="text-3xl font-bold text-slate-900">Review before sending</h1>
              <section className="space-y-3 rounded-2xl bg-slate-50 p-4">
                <h2 className="text-lg font-bold">Your words</h2>
                <p className="whitespace-pre-wrap text-slate-800">{transcriptOriginal || "Not stated"}</p>
                {transcriptEdited !== transcriptOriginal && <p className="whitespace-pre-wrap border-t border-slate-200 pt-3 text-slate-700"><strong>Your edited version:</strong> {transcriptEdited}</p>}
                {translationLoading && <p className="text-sm text-slate-600">Preparing an English translation…</p>}
                {translationEn && <div className="border-t border-slate-200 pt-3"><AIGeneratedBadge /><p className="mt-2 whitespace-pre-wrap">{translationEn}</p><p className="text-xs text-slate-500">AI-generated translation{translationProvider ? ` · ${translationProvider}` : ""}; original words are kept above.</p></div>}
                {translationError && <p className="text-sm text-slate-600">English translation is not available. Your original words will still be sent.</p>}
              </section>
              <section className="grid gap-3 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2">
                <h2 className="text-lg font-bold sm:col-span-2">Basic details</h2>
                <p><strong>Name:</strong> {aboutYou.preferred_name || "Not stated"}</p>
                <p><strong>Age:</strong> {ageDisplay}</p>
                <p><strong>Sex:</strong> {sexDisplay}</p>
                <p><strong>Weight:</strong> {aboutYou.weight_kg ? `${aboutYou.weight_kg} kg` : "Not stated"}</p>
                <p><strong>Callback:</strong> {aboutYou.callback_consent && aboutYou.callback_phone ? aboutYou.callback_phone : "Not stated"}</p>
                <p className="sm:col-span-2"><strong>Allergies or medicines:</strong> {allergyChoice === "none" ? "None" : allergyChoice === "not_sure" ? "Not sure" : allergyChoice === "yes" ? allergyDetails : "Not stated"}</p>
                {pregnancyAnswer && <p><strong>Pregnancy/breastfeeding:</strong> {pregnancyAnswer.replace(/_/g, " ")}</p>}
              </section>

              <section className="space-y-3 rounded-2xl border border-sky-100 p-4">
                <h2 className="text-lg font-bold">Listen to the read-back</h2>
                <ListenButton text={readbackText} language={selectedLanguage} ttsConfigured={ttsConfigured} onPlaybackComplete={() => setHeardReadback(true)} />
                <label className="flex min-h-12 items-center gap-3 text-sm">
                  <input type="checkbox" disabled={!heardReadback} checked={confirmReadbackGate} onChange={(event) => setConfirmReadbackGate(event.target.checked)} className="h-5 w-5" />
                  I listened to the read-back
                </label>
                <label className="flex min-h-12 items-center gap-3 text-sm">
                  <input type="checkbox" checked={sendWithoutListening} onChange={(event) => setSendWithoutListening(event.target.checked)} className="h-5 w-5" />
                  Send without listening
                </label>
                <button type="button" className="min-h-10 text-sm font-semibold text-sky-800 underline" onClick={() => {
                  setHeardReadback(false);
                  setConfirmReadbackGate(false);
                  setStep(3);
                }}>
                  Something is wrong — go back to edit
                </button>
              </section>

              <details open={detailedOpen} onToggle={(event) => setDetailedOpen(event.currentTarget.open)} className="rounded-2xl border border-slate-200 p-4">
                <summary className="min-h-11 cursor-pointer py-2 text-lg font-bold">Add more details (optional)</summary>
                <div className="mt-4 space-y-8">
                  <section className="space-y-4">
                    <h3 className="text-lg font-semibold">Symptoms and location (optional)</h3>
                    <div className="flex flex-wrap gap-2">
                      {SYMPTOM_OPTIONS.map((option) => (
                        <button key={option.key} type="button" aria-pressed={symptoms.includes(option.key)} onClick={() => toggleItem(symptoms, option.key, setSymptoms)} className={`min-h-11 rounded-full border px-3 ${symptoms.includes(option.key) ? "border-sky-700 bg-sky-100" : "border-slate-300"}`}>
                          {option.labels[selectedLanguage as keyof typeof option.labels] ?? option.labels["en-IN"]}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2"><button type="button" onClick={() => setFrontBody(true)} className={`rounded-lg px-4 py-2 ${frontBody ? "bg-sky-100" : "bg-slate-100"}`}>Front</button><button type="button" onClick={() => setFrontBody(false)} className={`rounded-lg px-4 py-2 ${!frontBody ? "bg-sky-100" : "bg-slate-100"}`}>Back</button></div>
                    <div className="flex flex-wrap gap-2">
                      {BODY_AREAS.filter((area) => area.view === (frontBody ? "front" : "back")).map((area) => (
                        <button key={area.key} type="button" aria-pressed={bodyAreas.includes(area.key)} onClick={() => toggleItem(bodyAreas, area.key, setBodyAreas)} className={`min-h-11 rounded-full border px-3 ${bodyAreas.includes(area.key) ? "border-sky-700 bg-sky-100" : "border-slate-300"}`}>{area.label}</button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">{DURATION_CHIPS.map((duration) => <button key={duration} type="button" aria-pressed={durationText === duration} onClick={() => setDurationText(duration)} className={`min-h-11 rounded-full border px-3 ${durationText === duration ? "border-sky-700 bg-sky-100" : "border-slate-300"}`}>{duration}</button>)}</div>
                    <label className="block space-y-2"><span className="font-medium">How severe does it feel? (optional)</span><input aria-label="Severity" type="range" min={0} max={10} value={severity ?? 0} onChange={(event) => setSeverity(Number(event.target.value))} className="w-full" /><span className="text-sm text-slate-600">{severity === null ? "Not stated" : `${severity} of 10`}</span></label>
                  </section>
                  <section className="space-y-4"><h3 className="text-lg font-semibold">About this problem (optional)</h3><ProblemDetailsStep labels={labels} value={problemDetails} onChange={setProblemDetails} /></section>
                  <section className="space-y-4"><h3 className="text-lg font-semibold">Health history (optional)</h3><HealthHistoryStep labels={labels} value={healthHistory} onChange={setHealthHistory} /></section>
                  <section className="space-y-4"><h3 className="text-lg font-semibold">Medicines and allergies details (optional)</h3><MedicinesAllergiesStep labels={labels} value={medicinesAllergies} onChange={setMedicinesAllergies} /></section>
                  <section className="space-y-4"><h3 className="text-lg font-semibold">Reports, photos, and readings (optional)</h3><FilesAndReadingsStep labels={labels} files={uploadedFiles} onFilesChange={setUploadedFiles} readings={readings} onReadingsChange={setReadings} onEnsureDraft={async () => { if (!sessionReady) throw new Error("Start the consultation first."); }} /></section>
                </div>
              </details>

              {listenConsent && patientFullRecording && !voiceUploaded && !sendWithoutVoice && (
                <p className="text-sm text-slate-600">Your recording will be uploaded only because you chose to let the doctor listen. It is deleted after 72 hours.</p>
              )}
              {listenConsent && patientFullRecording && !voiceUploaded && (
                <label className="flex min-h-12 items-center gap-3 text-sm">
                  <input type="checkbox" checked={sendWithoutVoice} onChange={(event) => setSendWithoutVoice(event.target.checked)} className="h-5 w-5" />
                  If the recording upload fails, send my words without the audio
                </label>
              )}
              <Button size="lg" className="min-h-14 w-full" disabled={isSubmitting || (!confirmReadbackGate && !sendWithoutListening)} loading={isSubmitting} onClick={() => void handleSend()}>
                Send to doctor <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 6 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-6 text-center sm:p-10">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100"><CheckCircle2 className="h-8 w-8 text-emerald-700" /></div>
              <h1 className="text-3xl font-bold">Your words have been sent</h1>
              <p className="text-slate-700">Keep this access code to check your doctor&apos;s reply.</p>
              <p className="rounded-2xl bg-slate-100 px-5 py-4 font-mono text-3xl font-bold tracking-widest" aria-label="Access code">{formatAccessCode(accessCode)}</p>
              <Button variant="secondary" size="lg" className="min-h-14 w-full" onClick={() => window.print()}>Print this code</Button>
              <Link to="/track" className="inline-flex min-h-12 items-center font-semibold text-sky-800 underline">Check doctor&apos;s reply</Link>
            </CardBody>
          </Card>
        )}
      </PageContainer>
    </PublicLayout>
  );
}