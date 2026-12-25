import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, PhoneCall } from "lucide-react";
import { Link } from "react-router-dom";
import { AIGeneratedBadge, Alert, Badge, Button, Card, CardBody, Input, ListenButton } from "../components/ui";
import { PageContainer, PublicLayout } from "../components/layout";
import { formatAccessCode } from "../content/intakeTranslations";
import { DictationButton } from "../features/audio/DictationButton";
import { LongVoiceRecorder } from "../features/audio/LongVoiceRecorder";
import type { ChunkRecorderStatus } from "../features/audio/useChunkedRecorder";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import {
  ApiError,
  type IntakeDetailsData,
  confirmReadback,
  fetchCurrentUser,
  fetchAiStatus,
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

type ExplicitAnswer = "" | "none" | "not_sure" | "yes" | "taking";

function saveExplicitAnswer(status: ExplicitAnswer, details: string, positiveLabel: string): string | null {
  if (status === "none") return "None";
  if (status === "not_sure") return "Not sure";
  if (status === "yes" || status === "taking") return details.trim() || `${positiveLabel}; details not stated`;
  return null;
}

function displayExplicitAnswer(status: ExplicitAnswer, details: string, positiveLabel: string): string {
  if (status === "none") return "Patient said none";
  if (status === "not_sure") return "Patient is not sure";
  return saveExplicitAnswer(status, details, positiveLabel) ?? "Not stated";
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
  const [allergiesStatus, setAllergiesStatus] = useState<ExplicitAnswer>("");
  const [allergiesText, setAllergiesText] = useState("");
  const [medicinesStatus, setMedicinesStatus] = useState<ExplicitAnswer>("");
  const [medicinesText, setMedicinesText] = useState("");
  const [readings, setReadings] = useState<NonNullable<IntakeDetailsData["readings"]>>({});
  const [heardReadback, setHeardReadback] = useState(false);
  const [confirmReadbackGate, setConfirmReadbackGate] = useState(false);
  const [sendWithoutListening, setSendWithoutListening] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [translationError, setTranslationError] = useState(false);
  const allergyFieldRef = useRef<HTMLTextAreaElement>(null);
  const medicineFieldRef = useRef<HTMLTextAreaElement>(null);

  const aiStatus = fetchAiStatus;
  const [ttsConfigured, setTtsConfigured] = useState(false);
  const [translationConfigured, setTranslationConfigured] = useState(false);

  useEffect(() => {
    if (!sessionReady) return;
    void aiStatus().then((status) => {
      setTtsConfigured(status.tts_configured);
      setTranslationConfigured(status.translation_configured);
    }).catch(() => undefined);
  }, [aiStatus, sessionReady]);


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
      void Promise.all([
        patchIntakeDetails({ about_you: aboutYou, readings }),
        saveIntakeDraft({
          allergies_text: saveExplicitAnswer(allergiesStatus, allergiesText, "Yes"),
          medicines_text: saveExplicitAnswer(medicinesStatus, medicinesText, "Taking medicines"),
        }),
      ]).catch(() => setErrorMessage("Your details could not be autosaved. Please check your connection."));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [aboutYou, allergiesStatus, allergiesText, medicinesStatus, medicinesText, readings, sessionReady, step]);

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
      const currentUser = await fetchCurrentUser().catch(() => null);
      const existingGuestCode = currentUser?.role === "patient" && currentUser.is_guest
        ? currentUser.access_code
        : null;
      const started = existingGuestCode
        ? { access_code: existingGuestCode }
        : await startGuestSession(language);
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

  const continueFromDetails = async () => {
    setErrorMessage(null);
    setStep(5);
    setTranslationAttempted(false);
  };

  const readingsSummary = readings.measured_when === "not_measured"
    ? "Patient did not measure"
    : [
        readings.temperature_value !== null && readings.temperature_value !== undefined
          ? `Temperature ${readings.temperature_value} ${readings.temperature_unit ? `degrees ${readings.temperature_unit}` : "unit not stated"}`
          : null,
        readings.bp_systolic !== null && readings.bp_systolic !== undefined || readings.bp_diastolic !== null && readings.bp_diastolic !== undefined
          ? `Blood pressure ${readings.bp_systolic ?? "not stated"} over ${readings.bp_diastolic ?? "not stated"} mmHg`
          : null,
      ].filter(Boolean).join(", ") || "Not stated";

  const readbackText = [
    transcriptEdited.trim(),
    `Name: ${aboutYou.preferred_name || "Not stated"}`,
    `Age: ${aboutYou.age_years ?? (aboutYou.age_group ? ageGroupLabels[aboutYou.age_group] : "Not stated")}`,
    `Sex: ${aboutYou.sex || "Not stated"}`,
    `Weight: ${aboutYou.weight_kg !== null && aboutYou.weight_kg !== undefined ? `${aboutYou.weight_kg} kg` : aboutYou.weight_known === false ? "Patient does not know" : "Not stated"}`,
    `Height: ${aboutYou.height_cm !== null && aboutYou.height_cm !== undefined ? `${aboutYou.height_cm} cm` : aboutYou.height_known === false ? "Patient does not know" : "Not stated"}`,
    `Allergies: ${displayExplicitAnswer(allergiesStatus, allergiesText, "Yes")}`,
    `Current medicines: ${displayExplicitAnswer(medicinesStatus, medicinesText, "Taking medicines")}`,
    `Readings: ${readingsSummary}`,
  ].join(". ");

  const handleSend = async () => {
    if (isSubmitting || (!confirmReadbackGate && !sendWithoutListening)) return;
    if (readings.temperature_value !== null && readings.temperature_value !== undefined && !readings.temperature_unit) {
      setErrorMessage("Choose °C or °F for the temperature, or clear the value.");
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const original = transcriptOriginal.trim() ? transcriptOriginal : transcriptEdited;
      if (confirmReadbackGate) await confirmReadback();
      if (listenConsent && patientFullRecording && !voiceUploaded && !sendWithoutVoice) {
        await uploadPatientVoice(patientFullRecording);
        setVoiceUploaded(true);
      }
      await patchIntakeDetails({ about_you: aboutYou, readings });
      await saveIntakeDraft({
        transcript_original: original,
        transcript_edited: transcriptEdited,
        translation_en: translationEn,
        translation_provider: translationProvider,
        allergies_text: saveExplicitAnswer(allergiesStatus, allergiesText, "Yes"),
        medicines_text: saveExplicitAnswer(medicinesStatus, medicinesText, "Taking medicines"),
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
              <p className="text-lg leading-8 text-slate-700">We collect your original words and only the optional basic details you choose to share, including an optional callback phone only if you allow a doctor to call. The doctor handling your case can review them. Transcription audio segments are not kept. Your full recording is stored only if you turn on the separate listen option; it and your consultation are deleted after 72 hours. AI transcription or translation may make mistakes, and your original words stay available to the doctor. SunoCare AI does not diagnose or prescribe. You can skip optional questions or stop at any time.</p>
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
              <Input label="Weight in kg (optional)" type="number" min={1} max={350} value={aboutYou.weight_kg ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, weight_kg: event.target.value ? Number(event.target.value) : null, weight_known: event.target.value ? true : null })} />
              <button type="button" aria-pressed={aboutYou.weight_known === false} onClick={() => setAboutYou({ ...aboutYou, weight_kg: null, weight_known: false })} className={`min-h-11 w-fit rounded-full border px-4 ${aboutYou.weight_known === false ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                I do not know my weight
              </button>
              <Input label="Height in cm (optional)" type="number" min={30} max={260} value={aboutYou.height_cm ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, height_cm: event.target.value ? Number(event.target.value) : null, height_known: event.target.value ? true : null })} />
              <button type="button" aria-pressed={aboutYou.height_known === false} onClick={() => setAboutYou({ ...aboutYou, height_cm: null, height_known: false })} className={`min-h-11 w-fit rounded-full border px-4 ${aboutYou.height_known === false ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                I do not know my height
              </button>
              <label className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 p-3">
                <input type="checkbox" checked={Boolean(aboutYou.callback_consent)} onChange={(event) => setAboutYou({ ...aboutYou, callback_consent: event.target.checked, callback_phone: event.target.checked ? aboutYou.callback_phone : null })} className="h-5 w-5" />
                Doctor may call me
              </label>
              {aboutYou.callback_consent && <Input label="Callback phone (optional)" type="tel" value={aboutYou.callback_phone ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, callback_phone: event.target.value || null })} placeholder="10-digit Indian mobile number" />}

              <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <legend className="px-1 font-semibold">Allergies (optional)</legend>
                <div className="flex flex-wrap gap-2">
                  {[["none", "None known"], ["yes", "Yes"], ["not_sure", "Not sure"]].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={allergiesStatus === value} onClick={() => { const next = value as ExplicitAnswer; setAllergiesStatus(next); if (next !== "yes") setAllergiesText(""); }} className={`min-h-11 rounded-full border px-5 ${allergiesStatus === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                {allergiesStatus === "yes" && (
                  <div className="space-y-2">
                    <label htmlFor="allergy-details" className="block text-sm font-medium">What should the doctor know? (optional)</label>
                    <textarea ref={allergyFieldRef} id="allergy-details" rows={2} value={allergiesText} onChange={(event) => setAllergiesText(event.target.value)} className="w-full rounded-xl border border-slate-300 p-3" />
                    <DictationButton field={allergyFieldRef} language={selectedLanguage} value={allergiesText} onChange={setAllergiesText} />
                  </div>
                )}
              </fieldset>

              <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <legend className="px-1 font-semibold">Current medicines (optional)</legend>
                <div className="flex flex-wrap gap-2">
                  {[["none", "Not taking any"], ["taking", "Taking medicines"], ["not_sure", "Not sure"]].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={medicinesStatus === value} onClick={() => { const next = value as ExplicitAnswer; setMedicinesStatus(next); if (next !== "taking") setMedicinesText(""); }} className={`min-h-11 rounded-full border px-5 ${medicinesStatus === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                {medicinesStatus === "taking" && (
                  <div className="space-y-2">
                    <label htmlFor="current-medicines" className="block text-sm font-medium">What are you taking? (optional)</label>
                    <textarea ref={medicineFieldRef} id="current-medicines" rows={2} value={medicinesText} onChange={(event) => setMedicinesText(event.target.value)} className="w-full rounded-xl border border-slate-300 p-3" />
                    <DictationButton field={medicineFieldRef} language={selectedLanguage} value={medicinesText} onChange={setMedicinesText} />
                  </div>
                )}
              </fieldset>

              <fieldset className="space-y-4 rounded-2xl border border-slate-200 p-4">
                <legend className="px-1 font-semibold">Optional readings you have already measured</legend>
                <p className="text-sm text-slate-600">We show the values and units only; no interpretation is provided.</p>
                <div className="flex flex-wrap gap-2">
                  {[["today", "Today"], ["yesterday", "Yesterday"], ["earlier", "Earlier"], ["not_measured", "Don’t know / did not measure"]].map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={readings.measured_when === value} onClick={() => {
                      if (value === "not_measured") setReadings({ measured_when: "not_measured" });
                      else setReadings({ ...readings, measured_when: value as NonNullable<IntakeDetailsData["readings"]>["measured_when"] });
                    }} className={`min-h-11 rounded-full border px-4 ${readings.measured_when === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {label}
                    </button>
                  ))}
                </div>
                {readings.measured_when !== "not_measured" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <p className="text-sm font-medium">Temperature unit (optional)</p>
                      <div className="flex gap-2" role="group" aria-label="Temperature unit">
                        {[["C", "°C"], ["F", "°F"]].map(([unit, label]) => (
                          <button key={unit} type="button" aria-pressed={readings.temperature_unit === unit} onClick={() => setReadings({ ...readings, temperature_unit: unit as "C" | "F" })} className={`min-h-10 rounded-full border px-4 ${readings.temperature_unit === unit ? "border-sky-700 bg-sky-100" : "border-slate-300"}`}>{label}</button>
                        ))}
                      </div>
                      <Input label="Temperature value (optional)" type="number" step="0.1" disabled={!readings.temperature_unit} value={readings.temperature_value ?? ""} onChange={(event) => setReadings({ ...readings, temperature_value: event.target.value ? Number(event.target.value) : null, measured_when: readings.measured_when === "not_measured" ? null : readings.measured_when })} />
                    </div>
                    <Input label="Blood pressure — top (systolic mmHg, optional)" type="number" step="1" value={readings.bp_systolic ?? ""} onChange={(event) => setReadings({ ...readings, bp_systolic: event.target.value ? Number(event.target.value) : null })} />
                    <Input label="Blood pressure — bottom (diastolic mmHg, optional)" type="number" step="1" value={readings.bp_diastolic ?? ""} onChange={(event) => setReadings({ ...readings, bp_diastolic: event.target.value ? Number(event.target.value) : null })} />
                  </div>
                )}
              </fieldset>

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
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-3xl font-bold text-slate-900">Review before sending</h1>
                <Badge variant="info">Patient-reported, not verified</Badge>
              </div>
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
                <p><strong>Weight:</strong> {aboutYou.weight_kg !== null && aboutYou.weight_kg !== undefined ? `${aboutYou.weight_kg} kg` : aboutYou.weight_known === false ? "Patient does not know" : "Not stated"}</p>
                <p><strong>Height:</strong> {aboutYou.height_cm !== null && aboutYou.height_cm !== undefined ? `${aboutYou.height_cm} cm` : aboutYou.height_known === false ? "Patient does not know" : "Not stated"}</p>
                <p><strong>Callback:</strong> {aboutYou.callback_consent && aboutYou.callback_phone ? aboutYou.callback_phone : aboutYou.callback_consent === false ? "Patient did not allow a call" : "Not stated"}</p>
                <p className="sm:col-span-2"><strong>Allergies:</strong> {displayExplicitAnswer(allergiesStatus, allergiesText, "Yes")}</p>
                <p className="sm:col-span-2"><strong>Current medicines:</strong> {displayExplicitAnswer(medicinesStatus, medicinesText, "Taking medicines")}</p>
                <p className="sm:col-span-2"><strong>Readings:</strong> {readingsSummary}</p>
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