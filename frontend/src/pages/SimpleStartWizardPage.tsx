import { useEffect, useRef, useState } from "react";

import { ArrowLeft, ArrowRight, CheckCircle2, PhoneCall } from "lucide-react";
import { Link } from "react-router-dom";
import { Alert, Badge, Button, Card, CardBody, Input, ListenButton } from "../components/ui";
import { LanguageDropdown } from "../components/ui/LanguageDropdown";
import { PatientLayout } from "../components/layout/PatientLayout";
import { formatAccessCode, SYMPTOM_OPTIONS, BODY_AREAS } from "../content/intakeTranslations";
import {
  formatPatientText,
  formatPatientNumber,
  getPatientLanguage,

  getPatientStrings,
  patientLanguageOptions,
  savePatientLanguage,
  type PatientLanguage,
} from "../content/patientLanguage";
import { DictationButton } from "../features/audio/DictationButton";
import { LongVoiceRecorder } from "../features/audio/LongVoiceRecorder";
import type { ChunkRecorderStatus } from "../features/audio/useChunkedRecorder";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { evaluateEmergencyWarning } from "../lib/emergencyRules";
import {
  createIdempotencyKey,
  flushPendingOfflineDraft,
  savePendingOfflineDraft,
} from "../lib/offlineDraft";
import { readAloudWithFallback } from "../lib/readAloud";
import {
  type IntakeDetailsData,
  confirmPatientFacts,
  confirmReadback,
  extractPatientFacts,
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

const AGE_GROUP_KEYS: AgeGroup[] = [
  "child_0_12",
  "teen_13_17",
  "adult_18_44",
  "middle_45_64",
  "senior_65_plus",
  "prefer_not_to_say",
];

type ExplicitAnswer = "" | "none" | "not_sure" | "yes" | "taking";

function saveExplicitAnswer(status: ExplicitAnswer, details: string, positiveLabel: string): string | null {
  if (status === "none") return "None";
  if (status === "not_sure") return "Not sure";
  if (status === "yes" || status === "taking") return details.trim() || `${positiveLabel}; details not stated`;
  return null;
}

function displayExplicitAnswer(
  status: ExplicitAnswer,
  details: string,
  positiveLabel: string,
  labels: { none: string; notSure: string; notStated: string; detailsNotStated: string },
): string {
  if (status === "none") return labels.none;
  if (status === "not_sure") return labels.notSure;
  if (status === "yes" || status === "taking") return details.trim() || `${positiveLabel}; ${labels.detailsNotStated}`;
  return labels.notStated;
}

export function SimpleStartWizardPage() {
  const [step, setStep] = useState(1);
  const [selectedLanguage, setSelectedLanguage] = useState<PatientLanguage>(() => getPatientLanguage() ?? "en-IN");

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
  const [intakeMode, setIntakeMode] = useState<"speak" | "type" | "pictures">("speak");
  const [pictureSymptoms, setPictureSymptoms] = useState<string[]>([]);
  const [pictureBodyAreas, setPictureBodyAreas] = useState<string[]>([]);
  const [picturePain, setPicturePain] = useState(0);
  const [guidanceStarted, setGuidanceStarted] = useState(false);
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
  const [extractedFacts, setExtractedFacts] = useState<Array<{ category: string; value: string; quote: string }> | null>(null);
  const [factsConfirmed, setFactsConfirmed] = useState(false);
  const [factsLoading, setFactsLoading] = useState(false);
  const [factsFailed, setFactsFailed] = useState(false);
  const [highlightedQuote, setHighlightedQuote] = useState<string | null>(null);
  const [translationWarnings, setTranslationWarnings] = useState<string[]>([]);
  const allergyFieldRef = useRef<HTMLTextAreaElement>(null);
  const medicineFieldRef = useRef<HTMLTextAreaElement>(null);

  const aiStatus = fetchAiStatus;
  const [ttsConfigured, setTtsConfigured] = useState(false);
  const [translationConfigured, setTranslationConfigured] = useState(false);
  const text = getPatientStrings(selectedLanguage);

  useDocumentMeta({
    title: `SunoCare AI — ${text.wizard.speakTitle}`,
    description: text.wizard.consentTitle,
  });

  useEffect(() => {
    if (step > 1) savePatientLanguage(selectedLanguage);
  }, [selectedLanguage, step]);

  const changeLanguage = (language: PatientLanguage) => {
    setSelectedLanguage(savePatientLanguage(language));
    if (sessionReady) {
      void saveIntakeDraft({ patient_language: language }).catch(() => setErrorMessage(getPatientStrings(language).wizard.errorDetails));
    }
  };

  useEffect(() => {
    if (!sessionReady) return;
    void aiStatus().then((status) => {
      setTtsConfigured(status.tts_configured);
      setTranslationConfigured(status.translation_configured);
    }).catch(() => undefined);
  }, [aiStatus, sessionReady]);

  useEffect(() => {
    const handleOnline = () => {
      void flushPendingOfflineDraft().then((submitted) => {
        if (submitted) {
          setAccessCode(submitted.access_code ?? accessCode);
          setStep(6);
        }
      }).catch(() => undefined);
    };
    window.addEventListener("online", handleOnline);
    return () => window.removeEventListener("online", handleOnline);
  }, [accessCode]);


  useEffect(() => {
    if (!sessionReady || step !== 3 || (!transcriptOriginal && !transcriptEdited)) return;
    const timer = window.setTimeout(() => {
      void saveIntakeDraft({
        transcript_original: transcriptOriginal,
        transcript_edited: transcriptEdited,
      }).catch(() => setErrorMessage(text.wizard.errorAutosave));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [sessionReady, step, transcriptEdited, transcriptOriginal, text.wizard.errorAutosave]);

  useEffect(() => {
    if (!sessionReady || step !== 4) return;
    const timer = window.setTimeout(() => {
      void Promise.all([
        patchIntakeDetails({ about_you: aboutYou, readings }),
        saveIntakeDraft({
          allergies_text: saveExplicitAnswer(allergiesStatus, allergiesText, "Yes"),
          medicines_text: saveExplicitAnswer(medicinesStatus, medicinesText, "Taking medicines"),
        }),
      ]).catch(() => setErrorMessage(text.wizard.errorDetails));
    }, 400);
    return () => window.clearTimeout(timer);
  }, [aboutYou, allergiesStatus, allergiesText, medicinesStatus, medicinesText, readings, sessionReady, step, text.wizard.errorDetails]);

  useEffect(() => {
    if (step !== 5 || !translationConfigured || selectedLanguage === "en-IN" || !transcriptOriginal.trim() || translationAttempted) return;
    setTranslationAttempted(true);
    setTranslationLoading(true);
    setTranslationWarnings([]);
    void translateText({ text: transcriptOriginal, source_language: selectedLanguage, target_language: "en-IN" })
      .then((response) => {
        setTranslationEn(response.translated_text);
        setTranslationProvider(response.provider);
        setTranslationWarnings(response.warnings ?? []);
        void saveIntakeDraft({ translation_en: response.translated_text, translation_provider: response.provider });
      })
      .catch(() => setTranslationError(true))
      .finally(() => setTranslationLoading(false));
  }, [selectedLanguage, step, transcriptOriginal, translationAttempted, translationConfigured]);

  const beginSession = async (language: string) => {
    const savedLanguage = savePatientLanguage(language);
    setSelectedLanguage(savedLanguage);
    const selectedText = getPatientStrings(savedLanguage);
    setErrorMessage(null);
    try {
      if (sessionReady) {
        await saveIntakeDraft({ patient_language: savedLanguage, helper_role: helpingSomeone ? "caregiver" : "self" });
        setStep(2);
        return;
      }
      const currentUser = await fetchCurrentUser().catch(() => null);
      const existingGuestCode = currentUser?.role === "patient" && currentUser.is_guest
        ? currentUser.access_code
        : null;
      const started = existingGuestCode
        ? { access_code: existingGuestCode }
        : await startGuestSession(savedLanguage);
      setAccessCode(started.access_code);
      setSessionReady(true);
      await saveIntakeDraft({
        patient_language: savedLanguage,
        helper_role: helpingSomeone ? "caregiver" : "self",
      });
      setStep(2);
    } catch {
      setErrorMessage(selectedText.wizard.errorStart);
    }
  };

  const saveConsent = async () => {
    if (!consentAccepted) return;
    setErrorMessage(null);
    try {
      await saveIntakeDraft({ consent_accepted: true, voice_listen_consent: listenConsent });
      setStep(3);
    } catch (error) {
      setErrorMessage(text.wizard.errorConsent);
    }
  };

  const updateTranscript = (original: string, edited: string) => {
    setTranscriptOriginal(original);
    setTranscriptEdited(edited);
  };

  const voiceSessionBusy = ["requesting", "recording", "paused", "processing"].includes(voiceStatus);

  const continueFromSpeak = async () => {
    if (intakeMode === "pictures") {
      const symptomText = pictureSymptoms.map((key) => {
        const item = SYMPTOM_OPTIONS.find((symptom) => symptom.key === key);
        return item?.labels[selectedLanguage as "en-IN" | "mr-IN" | "hi-IN"] ?? item?.labels["en-IN"] ?? key;
      }).join(", ");
      const bodyText = pictureBodyAreas.map((key) => {
        const item = BODY_AREAS.find((area) => area.key === key);
        const translated = item ? getPatientStrings(selectedLanguage).wizard.bodyAreas[key] : key;
        return translated ?? item?.label ?? key;
      }).join(", ");
      const painText = `${getPatientStrings(selectedLanguage).wizard.painScale}: ${formatPatientNumber(picturePain, selectedLanguage)}/10 (${picturePain === 0 ? text.wizard.painNone : picturePain === 10 ? text.wizard.painWorst : ""})`;
      const parts = [symptomText && `${text.wizard.symptomChoices}: ${symptomText}`, bodyText && `${text.wizard.bodyMap}: ${bodyText}`, painText].filter(Boolean);
      const report = `${text.common.patientReported}: ${parts.join(". ")}`;
      setTranscriptOriginal(report);
      setTranscriptEdited(report);
      try {
        await saveIntakeDraft({ transcript_original: report, transcript_edited: report });
        setErrorMessage(null);
        setStep(4);
      } catch {
        setErrorMessage(text.wizard.errorWords);
      }
      return;
    }
    if (intakeMode === "type") {
      setTypeInstead(true);
    }
    if (voiceSessionBusy) {
      setErrorMessage(text.wizard.errorContinue);
      return;
    }
    if (!transcriptOriginal.trim() && !transcriptEdited.trim()) {
      setErrorMessage(text.wizard.typeWords);
      return;
    }
    try {
      const original = transcriptOriginal.trim() ? transcriptOriginal : transcriptEdited;
      await saveIntakeDraft({ transcript_original: original, transcript_edited: transcriptEdited });
      setTranscriptOriginal(original);
      setErrorMessage(null);
      setStep(4);
    } catch (error) {
      setErrorMessage(text.wizard.errorWords);
    }
  };

  const continueFromDetails = async () => {
    setErrorMessage(null);
    setStep(5);
    setTranslationAttempted(false);
    setFactsConfirmed(false);
    setFactsLoading(true);
    setFactsFailed(false);
    setExtractedFacts(null);
    try {
      const result = await extractPatientFacts();
      setExtractedFacts(result.extracted_facts ?? []);
    } catch {
      setExtractedFacts(null);
      setFactsFailed(true);
    } finally {
      setFactsLoading(false);
    }
  };

  const readingsSummary = readings.measured_when === "not_measured"
    ? text.wizard.readingWhen.not_measured
    : [
        readings.temperature_value !== null && readings.temperature_value !== undefined
          ? `${text.wizard.temperature}: ${formatPatientNumber(readings.temperature_value, selectedLanguage)} ${readings.temperature_unit ? `°${readings.temperature_unit}` : text.common.notStated}`
          : null,
        readings.bp_systolic !== null && readings.bp_systolic !== undefined || readings.bp_diastolic !== null && readings.bp_diastolic !== undefined
          ? `${text.wizard.systolic}: ${readings.bp_systolic === null || readings.bp_systolic === undefined ? text.common.notStated : formatPatientNumber(readings.bp_systolic, selectedLanguage)}; ${text.wizard.diastolic}: ${readings.bp_diastolic === null || readings.bp_diastolic === undefined ? text.common.notStated : formatPatientNumber(readings.bp_diastolic, selectedLanguage)} ${text.wizard.pressureUnit}`
          : null,
      ].filter(Boolean).join("; ") || text.common.notStated;

  const ageDisplay = aboutYou.age_years !== null && aboutYou.age_years !== undefined
    ? formatPatientNumber(aboutYou.age_years, selectedLanguage)
    : aboutYou.age_group ? text.wizard.ageGroups[aboutYou.age_group] : text.common.notStated;
  const sexDisplay = aboutYou.sex ? text.wizard.sexOptions[aboutYou.sex] ?? text.common.notStated : text.common.notStated;
  const allergyDisplay = displayExplicitAnswer(allergiesStatus, allergiesText, text.common.yes, {
    none: text.wizard.allergiesOptions.none,
    notSure: text.wizard.allergiesOptions.not_sure,
    notStated: text.common.notStated,
    detailsNotStated: text.common.notStated,
  });
  const medicineDisplay = displayExplicitAnswer(medicinesStatus, medicinesText, text.wizard.medicinesOptions.taking, {
    none: text.wizard.medicinesOptions.none,
    notSure: text.wizard.medicinesOptions.not_sure,
    notStated: text.common.notStated,
    detailsNotStated: text.common.notStated,
  });
  const weightDisplay = aboutYou.weight_kg !== null && aboutYou.weight_kg !== undefined
    ? `${formatPatientNumber(aboutYou.weight_kg, selectedLanguage)} ${text.wizard.weightUnit}`
    : aboutYou.weight_known === false ? text.wizard.dontKnowWeight : text.common.notStated;
  const heightDisplay = aboutYou.height_cm !== null && aboutYou.height_cm !== undefined
    ? `${formatPatientNumber(aboutYou.height_cm, selectedLanguage)} ${text.wizard.heightUnit}`
    : aboutYou.height_known === false ? text.wizard.dontKnowHeight : text.common.notStated;

  const readbackText = [
    transcriptEdited.trim(),
    `${text.wizard.name}: ${aboutYou.preferred_name || text.common.notStated}`,
    `${text.wizard.ageLabel}: ${ageDisplay}`,
    `${text.wizard.sexLabel}: ${sexDisplay}`,
    `${text.wizard.weightLabel}: ${weightDisplay}`,
    `${text.wizard.heightLabel}: ${heightDisplay}`,
    `${text.wizard.allergiesLabel}: ${allergyDisplay}`,
    `${text.wizard.medicinesLabel}: ${medicineDisplay}`,
    `${text.wizard.readingsLabel}: ${readingsSummary}`,
  ].join(". ");

  const handleSend = async () => {
    if (isSubmitting || (!confirmReadbackGate && !sendWithoutListening)) return;
    if (readings.temperature_value !== null && readings.temperature_value !== undefined && !readings.temperature_unit) {
      setErrorMessage(text.wizard.chooseTemperatureUnit);
      return;
    }
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const original = transcriptOriginal.trim() ? transcriptOriginal : transcriptEdited;
      if (factsConfirmed) await confirmPatientFacts();
      if (confirmReadbackGate) await confirmReadback();
      if (listenConsent && patientFullRecording && !voiceUploaded && !sendWithoutVoice) {
        await uploadPatientVoice(patientFullRecording);
        setVoiceUploaded(true);
      }
      await patchIntakeDetails({ about_you: aboutYou, readings });
      const draftPayload = {
        transcript_original: original,
        transcript_edited: transcriptEdited,
        translation_en: translationEn,
        translation_provider: translationProvider,
        allergies_text: saveExplicitAnswer(allergiesStatus, allergiesText, "Yes"),
        medicines_text: saveExplicitAnswer(medicinesStatus, medicinesText, "Taking medicines"),
      };
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        savePendingOfflineDraft(draftPayload, true);
        setErrorMessage("Offline — your draft is saved locally and will send once connection returns.");
        return;
      }
      await saveIntakeDraft(draftPayload);
      const submitted = await submitIntake(createIdempotencyKey());
      setAccessCode(submitted.access_code ?? accessCode);
      setStep(6);
    } catch (error) {
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        savePendingOfflineDraft(
          {
            transcript_original: transcriptOriginal.trim() ? transcriptOriginal : transcriptEdited,
            transcript_edited: transcriptEdited,
          },
          true
        );
        setErrorMessage("Offline — your draft is saved locally and will send once connection returns.");
      } else {
        setErrorMessage(text.wizard.errorSend);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PatientLayout language={selectedLanguage} onLanguageChange={changeLanguage} showLanguageControl={step !== 1}>
      <div className="mx-auto max-w-3xl text-lg">
        <div className="mb-5 flex items-center justify-between gap-3">
          <span className="text-lg font-bold text-brand-700">SunoCare AI</span>
          {step < 6 && <span className="text-sm font-semibold text-slate-500">{formatPatientText(text.common.step, { step, total: 5 }, selectedLanguage)}</span>}
        </div>
        <Alert variant="warning" className="mb-5">
          <div className="flex flex-wrap items-center gap-2">
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <strong><a href="tel:112" className="underline">{text.layout.emergency}</a></strong>
            <span>{text.layout.safety}</span>
          </div>
        </Alert>
        {evaluateEmergencyWarning({
          symptoms: pictureSymptoms,
          severity,
          text: `${transcriptOriginal} ${transcriptEdited}`,
        }) && (
          <Alert variant="danger" className="mb-5" aria-live="polite">
            <a href="tel:112" className="font-bold underline">
              {text.layout.emergency}
            </a>{" "}
            {text.layout.safety}
          </Alert>
        )}
        {errorMessage && <Alert variant="danger" className="mb-5">{errorMessage}</Alert>}

        {step === 1 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-6 p-5 sm:p-8">
              <h1 className="text-3xl font-bold text-slate-900">{text.language.chooseTitle}</h1>
              <div className="space-y-2 font-semibold">
                <span className="block">{text.language.label}</span>
                <LanguageDropdown
                  options={patientLanguageOptions}
                  value={selectedLanguage}
                  onChange={(value) => changeLanguage(value as PatientLanguage)}
                  label={text.layout.languageAria}
                  searchPlaceholder={text.language.searchPlaceholder}
                  betaLabel={text.language.beta}
                  noResults={text.language.noLanguageResults}
                />
              </div>
              <label className="flex min-h-14 items-center gap-3 rounded-2xl border border-slate-200 p-4 text-base font-medium">
                <input type="checkbox" checked={helpingSomeone} onChange={(event) => setHelpingSomeone(event.target.checked)} className="h-5 w-5" />
                {text.wizard.helpingSomeone}
              </label>
              <Button type="button" aria-label={text.language.continue} size="lg" className="min-h-14 w-full" onClick={() => void beginSession(selectedLanguage)}>
                {text.language.continue} <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 2 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-6 p-5 sm:p-8">
              <button type="button" onClick={() => setStep(1)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> {text.common.back}</button>
              <h1 className="text-3xl font-bold text-slate-900">{text.wizard.consentTitle}</h1>
              <p className="text-lg leading-8 text-slate-700">{text.wizard.consentText}</p>
              <label className="flex min-h-14 items-start gap-3 rounded-2xl border border-slate-200 p-4 text-base">
                <input type="checkbox" checked={consentAccepted} onChange={(event) => setConsentAccepted(event.target.checked)} className="mt-1 h-5 w-5" />
                <span>{text.wizard.consentAgree}</span>
              </label>
              <label className="flex min-h-14 items-start gap-3 rounded-2xl border border-slate-200 p-4 text-base">
                <input type="checkbox" checked={listenConsent} onChange={(event) => setListenConsent(event.target.checked)} className="mt-1 h-5 w-5" />
                <span>{text.wizard.recordingConsent} <span className="block text-sm text-slate-600">{text.wizard.recordingConsentNote}</span></span>
              </label>
              <Button size="lg" disabled={!consentAccepted} className="min-h-14 w-full" onClick={() => void saveConsent()}>
                {text.common.continue} <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 3 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-4 sm:p-7">
              <button type="button" onClick={() => setStep(2)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> {text.common.back}</button>
              <h1 className="text-3xl font-bold text-slate-900">{text.wizard.intakeModeTitle}</h1>
              <p className="text-slate-700">{text.wizard.intakeModeDescription}</p>
              <div className="grid gap-3 sm:grid-cols-3" role="group" aria-label={text.wizard.intakeModeTitle}>
                {(["speak", "type", "pictures"] as const).map((mode) => {
                  const label = mode === "speak" ? text.wizard.modeSpeak : mode === "type" ? text.wizard.modeType : text.wizard.modePictures;
                  const description = mode === "speak" ? text.wizard.modeSpeakDescription : mode === "type" ? text.wizard.modeTypeDescription : text.wizard.modePicturesDescription;
                  return <button key={mode} type="button" aria-pressed={intakeMode === mode} onClick={() => setIntakeMode(mode)} className={`min-h-28 rounded-2xl border-2 p-4 text-left text-xl font-bold focus-visible:outline focus-visible:outline-4 focus-visible:outline-sky-700 ${intakeMode === mode ? "border-sky-700 bg-sky-50 text-slate-950" : "border-slate-400 bg-white text-slate-900 hover:bg-slate-100"}`}><span className="block">{label}</span><span className="mt-2 block text-base font-normal">{description}</span></button>;
                })}
              </div>
              {intakeMode === "speak" && <LongVoiceRecorder
                mode="patient"
                language={selectedLanguage}
                retainAudio={listenConsent}
                onTranscriptChange={updateTranscript}
                onFullRecording={setPatientFullRecording}
                onTypeInstead={() => setTypeInstead(true)}
                onStatus={(update) => setVoiceStatus(update.status)}
              />}
              {intakeMode === "type" && (
                <div className="space-y-2">
                  <label htmlFor="type-problem" className="font-semibold">{text.wizard.typeWords}</label>
                  <textarea id="type-problem" rows={5} value={transcriptEdited} onChange={(event) => { setTranscriptEdited(event.target.value); setTranscriptOriginal(event.target.value); }} className="w-full rounded-2xl border-2 border-slate-500 p-4 text-lg" />
                </div>
              )}
              {intakeMode === "pictures" && (
                <div className="space-y-5 rounded-2xl border-2 border-slate-300 bg-white p-4 text-slate-950">
                  <p>{text.wizard.pictureInstructions}</p>
                  <fieldset className="space-y-3"><legend className="font-bold">{text.wizard.symptomChoices}</legend><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{SYMPTOM_OPTIONS.map((symptom) => {
                    const label = symptom.labels[selectedLanguage as "en-IN" | "mr-IN" | "hi-IN"] ?? symptom.labels["en-IN"];
                    const selected = pictureSymptoms.includes(symptom.key);
                    return <button key={symptom.key} type="button" aria-pressed={selected} onClick={() => setPictureSymptoms(selected ? pictureSymptoms.filter((item) => item !== symptom.key) : [...pictureSymptoms, symptom.key])} className={`min-h-14 rounded-xl border-2 p-3 text-left text-base font-semibold ${selected ? "border-sky-800 bg-sky-100" : "border-slate-400 hover:bg-slate-100"}`}><span aria-hidden="true">{({ fever: "🌡️", cough: "😷", pain: "🤕", vomiting: "🤢", breathless: "🫁", dizzy: "💫", weakness: "🪫", rash: "🔴", diarrhoea: "🚻", headache: "🤕", chest_pain: "❤️‍🩹", fainting: "😵", seizure: "⚡", heavy_bleeding: "🩸", other: "➕" } as Record<string, string>)[symptom.key]} </span>{label}</button>;
                  })}</div></fieldset>
                  <fieldset className="space-y-3"><legend className="font-bold">{text.wizard.bodyMap}</legend><div className="flex gap-2">{(["front", "back"] as const).map((view) => <span key={view} className="rounded-full bg-slate-100 px-3 py-2 font-semibold">{view === "front" ? text.wizard.bodyMapFront : text.wizard.bodyMapBack}</span>)}</div><div className="grid grid-cols-2 gap-2 sm:grid-cols-3">{BODY_AREAS.map((area) => { const label = text.wizard.bodyAreas[area.key] ?? area.label; const selected = pictureBodyAreas.includes(area.key); return <button key={area.key} type="button" aria-pressed={selected} onClick={() => setPictureBodyAreas(selected ? pictureBodyAreas.filter((item) => item !== area.key) : [...pictureBodyAreas, area.key])} className={`min-h-12 rounded-xl border-2 p-3 text-left font-semibold ${selected ? "border-sky-800 bg-sky-100" : "border-slate-400 hover:bg-slate-100"}`}>{label}</button>; })}</div></fieldset>
                  <fieldset className="space-y-3"><legend className="font-bold">{text.wizard.painScale}</legend><div className="flex items-center justify-between gap-3"><span>{text.wizard.painNone}</span><span>{text.wizard.painWorst}</span></div><input aria-label={text.wizard.painScale} type="range" min="0" max="10" value={picturePain} onChange={(event) => setPicturePain(Number(event.target.value))} className="w-full accent-sky-800" /><output className="block text-center text-2xl font-bold">{formatPatientNumber(picturePain, selectedLanguage)} / 10</output><div className="flex flex-wrap gap-2">{[text.common.yes, text.common.no].map((label) => <button key={label} type="button" className="min-h-12 rounded-xl border-2 border-slate-400 px-6 font-semibold" aria-label={label}>{label}</button>)}</div></fieldset>
                </div>
              )}
              {typeInstead && intakeMode === "speak" && (
                <div className="space-y-2">
                  <label htmlFor="type-problem" className="font-semibold">{text.wizard.typeWords}</label>
                  <textarea id="type-problem" rows={5} value={transcriptEdited} onChange={(event) => setTranscriptEdited(event.target.value)} className="w-full rounded-2xl border border-slate-300 p-4" />
                </div>
              )}
              {intakeMode === "speak" && voiceSessionBusy && <p className="text-center text-sm text-slate-600">{text.wizard.waitForRecording}</p>}
              <p className="rounded-xl bg-amber-50 p-3 font-semibold text-slate-900">{text.wizard.signLanguageComingSoon}</p>
              <Button type="button" variant="secondary" className="min-h-12" onClick={() => {
                setGuidanceStarted(true);
                void readAloudWithFallback(text.wizard.intakeModeDescription, selectedLanguage);
              }}>{text.wizard.spokenGuidance}</Button>
              {guidanceStarted && <span className="sr-only" role="status">{text.wizard.spokenGuidance}</span>}
              <Button size="lg" className="min-h-16 w-full text-lg" disabled={intakeMode === "speak" && voiceSessionBusy} onClick={() => void continueFromSpeak()}>
                {text.wizard.continueDetails} <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
              {accessCode && <p className="text-center text-sm text-slate-500">{text.wizard.autosaved}</p>}
            </CardBody>
          </Card>
        )}

        {step === 4 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-5 sm:p-8">
              <button type="button" onClick={() => setStep(3)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> {text.common.back}</button>
              <h1 className="text-3xl font-bold text-slate-900">{text.wizard.detailsTitle}</h1>
              <Input label={text.wizard.preferredName} value={aboutYou.preferred_name ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, preferred_name: event.target.value || null })} />
              <div className="space-y-2">
                <Input id="age-years" label={text.wizard.age} type="number" min={0} max={120} value={aboutYou.age_years ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, age_years: event.target.value ? Number(event.target.value) : null, age_group: null })} placeholder={text.wizard.agePlaceholder} />
                <div className="flex flex-wrap gap-2">
                  {AGE_GROUP_KEYS.map((group) => (
                    <button key={group} type="button" aria-pressed={aboutYou.age_group === group} onClick={() => setAboutYou({ ...aboutYou, age_years: null, age_group: group })} className={`min-h-11 rounded-full border px-4 ${aboutYou.age_group === group ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {text.wizard.ageGroups[group]}
                    </button>
                  ))}
                </div>
              </div>
              <fieldset className="space-y-2">
                <legend className="font-semibold">{text.wizard.sex}</legend>
                <div className="flex flex-wrap gap-2">
                  {(["female", "male", "other", "prefer_not_to_say"] as const).map((value) => (
                    <button key={value} type="button" aria-pressed={aboutYou.sex === value} onClick={() => setAboutYou({ ...aboutYou, sex: value as NonNullable<typeof aboutYou.sex> })} className={`min-h-11 rounded-full border px-4 ${aboutYou.sex === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {text.wizard.sexOptions[value]}
                    </button>
                  ))}
                </div>
              </fieldset>
              <Input label={text.wizard.weight} type="number" min={1} max={350} value={aboutYou.weight_kg ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, weight_kg: event.target.value ? Number(event.target.value) : null, weight_known: event.target.value ? true : null })} />
              <button type="button" aria-pressed={aboutYou.weight_known === false} onClick={() => setAboutYou({ ...aboutYou, weight_kg: null, weight_known: false })} className={`min-h-11 w-fit rounded-full border px-4 ${aboutYou.weight_known === false ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                {text.wizard.dontKnowWeight}
              </button>
              <Input label={text.wizard.height} type="number" min={30} max={260} value={aboutYou.height_cm ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, height_cm: event.target.value ? Number(event.target.value) : null, height_known: event.target.value ? true : null })} />
              <button type="button" aria-pressed={aboutYou.height_known === false} onClick={() => setAboutYou({ ...aboutYou, height_cm: null, height_known: false })} className={`min-h-11 w-fit rounded-full border px-4 ${aboutYou.height_known === false ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                {text.wizard.dontKnowHeight}
              </button>
              <label className="flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 p-3">
                <input type="checkbox" checked={Boolean(aboutYou.callback_consent)} onChange={(event) => setAboutYou({ ...aboutYou, callback_consent: event.target.checked, callback_phone: event.target.checked ? aboutYou.callback_phone : null })} className="h-5 w-5" />
                {text.wizard.doctorMayCall}
              </label>
              {aboutYou.callback_consent && <Input label={text.wizard.callbackPhone} type="tel" value={aboutYou.callback_phone ?? ""} onChange={(event) => setAboutYou({ ...aboutYou, callback_phone: event.target.value || null })} placeholder={text.wizard.phonePlaceholder} />}

              <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <legend className="px-1 font-semibold">{text.wizard.allergies}</legend>
                <div className="flex flex-wrap gap-2">
                  {(["none", "yes", "not_sure"] as const).map((value) => (
                    <button key={value} type="button" aria-pressed={allergiesStatus === value} onClick={() => { const next = value as ExplicitAnswer; setAllergiesStatus(next); if (next !== "yes") setAllergiesText(""); }} className={`min-h-11 rounded-full border px-5 ${allergiesStatus === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {text.wizard.allergiesOptions[value]}
                    </button>
                  ))}
                </div>
                {allergiesStatus === "yes" && (
                  <div className="space-y-2">
                    <label htmlFor="allergy-details" className="block text-sm font-medium">{text.wizard.allergyDetails}</label>
                    <textarea ref={allergyFieldRef} id="allergy-details" rows={2} value={allergiesText} onChange={(event) => setAllergiesText(event.target.value)} className="w-full rounded-xl border border-slate-300 p-3" />
                    <DictationButton field={allergyFieldRef} language={selectedLanguage} value={allergiesText} onChange={setAllergiesText} />
                  </div>
                )}
              </fieldset>

              <fieldset className="space-y-3 rounded-2xl border border-slate-200 p-4">
                <legend className="px-1 font-semibold">{text.wizard.medicines}</legend>
                <div className="flex flex-wrap gap-2">
                  {(["none", "taking", "not_sure"] as const).map((value) => (
                    <button key={value} type="button" aria-pressed={medicinesStatus === value} onClick={() => { const next = value as ExplicitAnswer; setMedicinesStatus(next); if (next !== "taking") setMedicinesText(""); }} className={`min-h-11 rounded-full border px-5 ${medicinesStatus === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {text.wizard.medicinesOptions[value]}
                    </button>
                  ))}
                </div>
                {medicinesStatus === "taking" && (
                  <div className="space-y-2">
                    <label htmlFor="current-medicines" className="block text-sm font-medium">{text.wizard.medicineDetails}</label>
                    <textarea ref={medicineFieldRef} id="current-medicines" rows={2} value={medicinesText} onChange={(event) => setMedicinesText(event.target.value)} className="w-full rounded-xl border border-slate-300 p-3" />
                    <DictationButton field={medicineFieldRef} language={selectedLanguage} value={medicinesText} onChange={setMedicinesText} />
                  </div>
                )}
              </fieldset>

              <fieldset className="space-y-4 rounded-2xl border border-slate-200 p-4">
                <legend className="px-1 font-semibold">{text.wizard.readings}</legend>
                <p className="text-sm text-slate-600">{text.wizard.readingsNote}</p>
                <div className="flex flex-wrap gap-2">
                  {(["today", "yesterday", "earlier", "not_measured"] as const).map((value) => (
                    <button key={value} type="button" aria-pressed={readings.measured_when === value} onClick={() => {
                      if (value === "not_measured") setReadings({ measured_when: "not_measured" });
                      else setReadings({ ...readings, measured_when: value as NonNullable<IntakeDetailsData["readings"]>["measured_when"] });
                    }} className={`min-h-11 rounded-full border px-4 ${readings.measured_when === value ? "border-sky-700 bg-sky-100 text-sky-900" : "border-slate-300"}`}>
                      {text.wizard.readingWhen[value]}
                    </button>
                  ))}
                </div>
                {readings.measured_when !== "not_measured" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      <p className="text-sm font-medium">{text.wizard.temperatureUnit}</p>
                      <div className="flex gap-2" role="group" aria-label={text.wizard.temperatureUnit}>
                        {[["C", "°C"], ["F", "°F"]].map(([unit, label]) => (
                          <button key={unit} type="button" aria-pressed={readings.temperature_unit === unit} onClick={() => setReadings({ ...readings, temperature_unit: unit as "C" | "F" })} className={`min-h-10 rounded-full border px-4 ${readings.temperature_unit === unit ? "border-sky-700 bg-sky-100" : "border-slate-300"}`}>{label}</button>
                        ))}
                      </div>
                      <Input label={text.wizard.temperature} type="number" step="0.1" disabled={!readings.temperature_unit} value={readings.temperature_value ?? ""} onChange={(event) => setReadings({ ...readings, temperature_value: event.target.value ? Number(event.target.value) : null, measured_when: readings.measured_when === "not_measured" ? null : readings.measured_when })} />
                    </div>
                    <Input label={text.wizard.systolic} type="number" step="1" value={readings.bp_systolic ?? ""} onChange={(event) => setReadings({ ...readings, bp_systolic: event.target.value ? Number(event.target.value) : null })} />
                    <Input label={text.wizard.diastolic} type="number" step="1" value={readings.bp_diastolic ?? ""} onChange={(event) => setReadings({ ...readings, bp_diastolic: event.target.value ? Number(event.target.value) : null })} />
                  </div>
                )}
              </fieldset>

              <Button size="lg" className="min-h-14 w-full" onClick={() => void continueFromDetails()}>
                {text.wizard.review} <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 5 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-5 sm:p-8">
              <button type="button" onClick={() => setStep(4)} className="inline-flex min-h-10 items-center text-sky-800"><ArrowLeft className="mr-2 h-4 w-4" /> {text.common.back}</button>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-3xl font-bold text-slate-900">{text.wizard.reviewTitle}</h1>
                <Badge variant="info">{text.common.patientReported}</Badge>
              </div>
              <section className="space-y-3 rounded-2xl bg-slate-50 p-4">
                <h2 className="text-lg font-bold">{text.wizard.words}</h2>
                <p className="whitespace-pre-wrap text-slate-800">{transcriptOriginal || text.common.notStated}</p>
                {highlightedQuote && transcriptOriginal.includes(highlightedQuote) && <p className="rounded-lg bg-amber-100 p-3 text-slate-900"><strong>{text.wizard.factSource}:</strong> <mark>{highlightedQuote}</mark></p>}
                {transcriptEdited !== transcriptOriginal && <p className="whitespace-pre-wrap border-t border-slate-200 pt-3 text-slate-700"><strong>{text.wizard.editedWords}</strong> {transcriptEdited}</p>}
                {translationLoading && <p className="text-sm text-slate-600">{text.wizard.translationLoading}</p>}
                {translationEn && <div className="border-t border-slate-200 pt-3"><Badge variant="info">{text.wizard.translationLabel}</Badge><p className="mt-2 whitespace-pre-wrap">{translationEn}</p><p className="text-xs text-slate-500">{text.wizard.translationNote}</p></div>}
                {translationError && <p className="text-sm text-slate-600">{text.wizard.translationUnavailable}</p>}
                {(translationEn || translationError) && (translationWarnings.includes("numbers_may_have_changed") || translationWarnings.includes("negation_may_have_changed")) && <div role="alert" className="space-y-1 rounded-xl border border-amber-400 bg-amber-50 p-3 text-amber-950">{translationWarnings.includes("numbers_may_have_changed") && <p>{text.wizard.numberChangedWarning}</p>}{translationWarnings.includes("negation_may_have_changed") && <p>{text.wizard.negationChangedWarning}</p>}</div>}
                <div className="space-y-3 border-t border-slate-200 pt-3">
                  <h2 className="text-lg font-bold">{text.wizard.factSummary}</h2>
                  {factsLoading && <p role="status">{text.common.loading}</p>}
                  {factsFailed && <p>{text.wizard.factExtractionUnavailable}</p>}
                  {extractedFacts !== null && <ul className="space-y-2">{(["symptom", "duration", "negation", "medicines", "allergies"] as const).map((category) => {
                    const facts = extractedFacts.filter((fact) => fact.category === category);
                    return <li key={category}><strong>{category === "symptom" ? text.wizard.symptomFactLabel : category === "duration" ? text.wizard.durationFactLabel : category === "negation" ? text.wizard.negationFactLabel : category === "medicines" ? text.wizard.medicinesFactLabel : text.wizard.allergiesFactLabel}:</strong> {facts.length ? facts.map((fact, index) => <button type="button" key={`${fact.quote}-${index}`} onClick={() => setHighlightedQuote(fact.quote)} className="ml-1 underline decoration-dotted">{fact.value} — “{fact.quote}”</button>) : text.common.notStated}</li>;
                  })}</ul>}
                  <label className="flex min-h-12 items-center gap-3 text-sm"><input type="checkbox" checked={factsConfirmed} disabled={factsLoading} onChange={(event) => setFactsConfirmed(event.target.checked)} className="h-5 w-5" />{factsConfirmed ? text.wizard.factsConfirmed : text.wizard.confirmFacts}</label>
                </div>
              </section>
              <section className="grid gap-3 rounded-2xl border border-slate-200 p-4 sm:grid-cols-2">
                <h2 className="text-lg font-bold sm:col-span-2">{text.wizard.basicDetails}</h2>
                <p><strong>{text.wizard.name}:</strong> {aboutYou.preferred_name || text.common.notStated}</p>
                <p><strong>{text.wizard.ageLabel}:</strong> {ageDisplay}</p>
                <p><strong>{text.wizard.sexLabel}:</strong> {sexDisplay}</p>
                <p><strong>{text.wizard.weightLabel}:</strong> {weightDisplay}</p>
                <p><strong>{text.wizard.heightLabel}:</strong> {heightDisplay}</p>
                <p><strong>{text.wizard.callback}:</strong> {aboutYou.callback_consent && aboutYou.callback_phone ? aboutYou.callback_phone : aboutYou.callback_consent === false ? text.wizard.callbackNotAllowed : text.common.notStated}</p>
                <p className="sm:col-span-2"><strong>{text.wizard.allergiesLabel}:</strong> {allergyDisplay}</p>
                <p className="sm:col-span-2"><strong>{text.wizard.medicinesLabel}:</strong> {medicineDisplay}</p>
                <p className="sm:col-span-2"><strong>{text.wizard.readingsLabel}:</strong> {readingsSummary}</p>
              </section>

              <section className="space-y-3 rounded-2xl border border-sky-100 p-4">
                <h2 className="text-lg font-bold">{text.wizard.readBack}</h2>
                <ListenButton text={readbackText} language={selectedLanguage} uiLanguage={selectedLanguage} ttsConfigured={ttsConfigured} onPlaybackComplete={() => setHeardReadback(true)} />
                <label className="flex min-h-12 items-center gap-3 text-sm">
                  <input type="checkbox" disabled={!heardReadback} checked={confirmReadbackGate} onChange={(event) => setConfirmReadbackGate(event.target.checked)} className="h-5 w-5" />
                  {text.wizard.listenConfirmed}
                </label>
                <label className="flex min-h-12 items-center gap-3 text-sm">
                  <input type="checkbox" checked={sendWithoutListening} onChange={(event) => setSendWithoutListening(event.target.checked)} className="h-5 w-5" />
                  {text.wizard.sendWithoutListening}
                </label>
                <button type="button" className="min-h-10 text-sm font-semibold text-sky-800 underline" onClick={() => {
                  setHeardReadback(false);
                  setConfirmReadbackGate(false);
                  setStep(3);
                }}>
                  {text.wizard.editWords}
                </button>
              </section>


              {listenConsent && patientFullRecording && !voiceUploaded && !sendWithoutVoice && (
                <p className="text-sm text-slate-600">{text.wizard.recordingWillUpload}</p>
              )}
              {listenConsent && patientFullRecording && !voiceUploaded && (
                <label className="flex min-h-12 items-center gap-3 text-sm">
                  <input type="checkbox" checked={sendWithoutVoice} onChange={(event) => setSendWithoutVoice(event.target.checked)} className="h-5 w-5" />
                  {text.wizard.sendWithoutAudio}
                </label>
              )}
              <Button size="lg" className="min-h-14 w-full" disabled={isSubmitting || (!confirmReadbackGate && !sendWithoutListening)} loading={isSubmitting} onClick={() => void handleSend()}>
                {isSubmitting ? text.wizard.sending : text.wizard.send} <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </CardBody>
          </Card>
        )}

        {step === 6 && (
          <Card className="rounded-3xl">
            <CardBody className="space-y-5 p-6 text-center sm:p-10">
              <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-100"><CheckCircle2 className="h-8 w-8 text-emerald-700" /></div>
              <h1 className="text-3xl font-bold">{text.wizard.doneTitle}</h1>
              <p className="text-slate-700">{text.wizard.doneText}</p>
              <p className="rounded-2xl bg-slate-100 px-5 py-4 font-mono text-3xl font-bold tracking-widest" aria-label={text.wizard.accessCode}>{formatAccessCode(accessCode)}</p>
              <Button variant="secondary" size="lg" className="min-h-14 w-full" onClick={() => window.print()}>{text.wizard.printCode}</Button>
              <Link to="/track" className="inline-flex min-h-12 items-center font-semibold text-sky-800 underline">{text.wizard.checkReply}</Link>
            </CardBody>
          </Card>
        )}
      </div>
    </PatientLayout>
  );
}