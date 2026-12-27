import { patientEn, type PatientStrings } from "./patient.en";
import { patientAs } from "./patient.as-IN";
import { patientBn } from "./patient.bn-IN";
import { patientBrx } from "./patient.brx-IN";
import { patientDoi } from "./patient.doi-IN";
import { patientGu } from "./patient.gu-IN";
import { patientHi } from "./patient.hi";
import { patientKn } from "./patient.kn-IN";
import { patientKok } from "./patient.kok-IN";
import { patientKs } from "./patient.ks-IN";
import { patientMai } from "./patient.mai-IN";
import { patientMl } from "./patient.ml-IN";
import { patientMni } from "./patient.mni-IN";
import { patientMr } from "./patient.mr";
import { patientNe } from "./patient.ne-IN";
import { patientOd } from "./patient.od-IN";
import { patientPa } from "./patient.pa-IN";
import { patientSa } from "./patient.sa-IN";
import { patientSat } from "./patient.sat-IN";
import { patientSd } from "./patient.sd-IN";
import { patientTa } from "./patient.ta-IN";
import { patientTe } from "./patient.te-IN";
import { patientUr } from "./patient.ur-IN";

export const patientLanguageOptions = [
  { code: "as-IN", native: "অসমীয়া", english: "Assamese", script: "Bengali", rtl: false, beta: true },
  { code: "bn-IN", native: "বাংলা", english: "Bengali", script: "Bengali", rtl: false, beta: true },
  { code: "brx-IN", native: "बड़ो", english: "Bodo", script: "Devanagari", rtl: false, beta: true },
  { code: "doi-IN", native: "डोगरी", english: "Dogri", script: "Devanagari", rtl: false, beta: true },
  { code: "en-IN", native: "English", english: "English", script: "Latin", rtl: false, beta: false },
  { code: "gu-IN", native: "ગુજરાતી", english: "Gujarati", script: "Gujarati", rtl: false, beta: true },
  { code: "hi-IN", native: "हिन्दी", english: "Hindi", script: "Devanagari", rtl: false, beta: false },
  { code: "kn-IN", native: "ಕನ್ನಡ", english: "Kannada", script: "Kannada", rtl: false, beta: true },
  { code: "ks-IN", native: "کٲشُر", english: "Kashmiri", script: "Arabic", rtl: true, beta: true },
  { code: "kok-IN", native: "कोंकणी", english: "Konkani", script: "Devanagari", rtl: false, beta: true },
  { code: "mai-IN", native: "मैथिली", english: "Maithili", script: "Devanagari", rtl: false, beta: true },
  { code: "ml-IN", native: "മലയാളം", english: "Malayalam", script: "Malayalam", rtl: false, beta: true },
  { code: "mni-IN", native: "ꯃꯩꯇꯩꯂꯣꯟ", english: "Manipuri (Meitei)", script: "Meetei Mayek", rtl: false, beta: true },
  { code: "mr-IN", native: "मराठी", english: "Marathi", script: "Devanagari", rtl: false, beta: false },
  { code: "ne-IN", native: "नेपाली", english: "Nepali", script: "Devanagari", rtl: false, beta: true },
  { code: "od-IN", native: "ଓଡ଼ିଆ", english: "Odia", script: "Odia", rtl: false, beta: true },
  { code: "pa-IN", native: "ਪੰਜਾਬੀ", english: "Punjabi", script: "Gurmukhi", rtl: false, beta: true },
  { code: "sa-IN", native: "संस्कृतम्", english: "Sanskrit", script: "Devanagari", rtl: false, beta: true },
  { code: "sat-IN", native: "ᱥᱟᱱᱛᱟᱲᱤ", english: "Santali", script: "Ol Chiki", rtl: false, beta: true },
  { code: "sd-IN", native: "سنڌي", english: "Sindhi", script: "Arabic", rtl: true, beta: true },
  { code: "ta-IN", native: "தமிழ்", english: "Tamil", script: "Tamil", rtl: false, beta: true },
  { code: "te-IN", native: "తెలుగు", english: "Telugu", script: "Telugu", rtl: false, beta: true },
  { code: "ur-IN", native: "اردو", english: "Urdu", script: "Arabic", rtl: true, beta: true },
] as const;

export type PatientLanguage = (typeof patientLanguageOptions)[number]["code"];
export type ScriptName = (typeof patientLanguageOptions)[number]["script"];

const LANGUAGE_STORAGE_KEY = "sunocare_patient_language";
const localizedDictionaryByCode: Partial<Record<PatientLanguage, Partial<PatientStrings>>> = {
  "as-IN": patientAs, "bn-IN": patientBn, "brx-IN": patientBrx, "doi-IN": patientDoi,
  "gu-IN": patientGu, "hi-IN": patientHi, "kn-IN": patientKn, "kok-IN": patientKok,
  "ks-IN": patientKs, "mai-IN": patientMai, "ml-IN": patientMl, "mni-IN": patientMni,
  "mr-IN": patientMr, "ne-IN": patientNe, "od-IN": patientOd, "pa-IN": patientPa,
  "sa-IN": patientSa, "sat-IN": patientSat, "sd-IN": patientSd, "ta-IN": patientTa,
  "te-IN": patientTe, "ur-IN": patientUr,
};

const hasLanguage = (language: string | null | undefined): language is PatientLanguage =>
  patientLanguageOptions.some((item) => item.code === language);

export function normalizePatientLanguage(language: string | null | undefined): PatientLanguage {
  return hasLanguage(language) ? language : "en-IN";
}

export function getPatientLanguage(): PatientLanguage | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return hasLanguage(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function savePatientLanguage(language: string): PatientLanguage {
  const normalized = normalizePatientLanguage(language);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, normalized);
    } catch {
      // Session language still applies if browser storage is unavailable.
    }
  }
  if (typeof document !== "undefined") {
    document.documentElement.lang = normalized;
    document.documentElement.dir = getPatientLanguageDirection(normalized);
  }
  return normalized;
}

function completeWithEnglishFallback(candidate: Partial<PatientStrings> | undefined): PatientStrings {
  if (!candidate) return patientEn;
  const merge = (fallback: unknown, value: unknown): unknown => {
    if (typeof fallback === "string") return typeof value === "string" && value.trim() ? value : fallback;
    if (!fallback || typeof fallback !== "object" || Array.isArray(fallback)) return value ?? fallback;
    const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
    return Object.fromEntries(Object.entries(fallback).map(([key, child]) => [key, merge(child, source[key])]));
  };
  return merge(patientEn, candidate) as PatientStrings;
}

export function getPatientStrings(language: string | null | undefined): PatientStrings {
  return completeWithEnglishFallback(localizedDictionaryByCode[normalizePatientLanguage(language)]);
}

export function getPatientLanguageName(language: string | null | undefined, displayLanguage?: string): string {
  const item = patientLanguageOptions.find((option) => option.code === normalizePatientLanguage(language));
  if (!item) return "English · English";
  const beta = item.beta ? ` · ${getPatientStrings(displayLanguage).language.beta}` : "";
  return `${item.native} · ${item.english}${beta}`;
}

export function getPatientLanguageMetadata(language: string | null | undefined) {
  return patientLanguageOptions.find((item) => item.code === normalizePatientLanguage(language))!;
}

export function getPatientLanguageDirection(language: string | null | undefined): "ltr" | "rtl" {
  return getPatientLanguageMetadata(language).rtl ? "rtl" : "ltr";
}

export function isPatientTtsSupported(language: string | null | undefined): boolean {
  return ["en-IN", "hi-IN", "bn-IN", "gu-IN", "kn-IN", "ml-IN", "mr-IN", "od-IN", "pa-IN", "ta-IN", "te-IN"].includes(normalizePatientLanguage(language));
}

export function getDictionaryModuleCount(): number {
  return Object.keys(localizedDictionaryByCode).length + 1;
}

export function findMissingPatientTranslationKeys(candidate: unknown, fallback: unknown = patientEn, prefix = ""): string[] {
  if (typeof fallback === "string") {
    return typeof candidate === "string" && candidate.trim() ? [] : [prefix];
  }
  if (!fallback || typeof fallback !== "object" || Array.isArray(fallback)) return [];
  const source = candidate && typeof candidate === "object" ? candidate as Record<string, unknown> : {};
  return Object.entries(fallback).flatMap(([key, child]) => findMissingPatientTranslationKeys(
    source[key], child, prefix ? `${prefix}.${key}` : key,
  ));
}

export function formatPatientNumber(value: number, language: string): string {
  return new Intl.NumberFormat(normalizePatientLanguage(language), { useGrouping: false }).format(value);
}

export function formatPatientText(text: string, values: Record<string, string | number>, language = "en-IN"): string {
  return text.replace(/\{(\w+)\}/g, (_match, key: string) => {
    const value = values[key];
    return typeof value === "number" ? formatPatientNumber(value, language) : String(value ?? "");
  });
}

export function formatPatientDate(value: string | Date, language: string): string {
  return new Intl.DateTimeFormat(normalizePatientLanguage(language), { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function localizePatientRecorderMessage(message: string | null, language: string): string | null {
  if (!message) return null;
  const audio = getPatientStrings(language).audio;
  if (message === audio.sessionLimit || message === audio.voiceNotConfigured || message === audio.failedPart) return message;
  if (/permission was denied/i.test(message)) return audio.permissionDenied;
  if (/disconnected/i.test(message)) return audio.microphoneDisconnected;
  if (/not supported in this browser/i.test(message)) return audio.unsupportedBrowser;
  if (/could not transcribe|transcription failed|transcribe this part/i.test(message)) return audio.failedPart;
  if (/microphone|microphone recording/i.test(message)) return audio.microphoneUnavailable;
  return audio.failedPart;
}
