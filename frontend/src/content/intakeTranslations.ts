export type SupportedIntakeLang = "en-IN" | "mr-IN" | "hi-IN";

export interface SymptomOption {
  key: string;
  labels: Record<SupportedIntakeLang, string>;
}

export const SYMPTOM_OPTIONS: SymptomOption[] = [
  { key: "fever", labels: { "en-IN": "Fever", "mr-IN": "ताप", "hi-IN": "बुखार" } },
  { key: "cough", labels: { "en-IN": "Cough", "mr-IN": "खोकला", "hi-IN": "खांसी" } },
  { key: "pain", labels: { "en-IN": "Pain", "mr-IN": "दुखणे", "hi-IN": "दर्द" } },
  { key: "vomiting", labels: { "en-IN": "Vomiting", "mr-IN": "उलटी", "hi-IN": "उल्टी" } },
  {
    key: "breathless",
    labels: { "en-IN": "Breathless", "mr-IN": "श्वास लागणे", "hi-IN": "सांस फूलना" },
  },
  { key: "dizzy", labels: { "en-IN": "Dizzy", "mr-IN": "चक्कर येणे", "hi-IN": "चक्कर आना" } },
  { key: "weakness", labels: { "en-IN": "Weakness", "mr-IN": "अशक्तपणा", "hi-IN": "कमज़ोरी" } },
  { key: "rash", labels: { "en-IN": "Rash", "mr-IN": "पुरळ", "hi-IN": "दाने / चकत्ते" } },
  { key: "diarrhoea", labels: { "en-IN": "Diarrhoea", "mr-IN": "जुलाब", "hi-IN": "दस्त" } },
  { key: "headache", labels: { "en-IN": "Headache", "mr-IN": "डोकेदुखी", "hi-IN": "सिरदर्द" } },
  {
    key: "chest_pain",
    labels: { "en-IN": "Chest pain", "mr-IN": "छातीत दुखणे", "hi-IN": "सीने में दर्द" },
  },
  {
    key: "fainting",
    labels: { "en-IN": "Fainting", "mr-IN": "बेशुद्ध होणे", "hi-IN": "बेहोश होना" },
  },
  {
    key: "seizure",
    labels: { "en-IN": "Seizure / Fits", "mr-IN": "झटके", "hi-IN": "दौरे / मिरगी" },
  },
  {
    key: "heavy_bleeding",
    labels: { "en-IN": "Heavy bleeding", "mr-IN": "जास्त रक्तस्त्राव", "hi-IN": "ज़्यादा खून बहना" },
  },
  { key: "other", labels: { "en-IN": "Other", "mr-IN": "इतर", "hi-IN": "अन्य" } },
];

export interface BodyAreaOption {
  key: string;
  view: "front" | "back";
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const BODY_AREAS: BodyAreaOption[] = [
  { key: "head", view: "front", label: "Head & Neck", x: 75, y: 12, w: 50, h: 42 },
  { key: "chest", view: "front", label: "Chest", x: 64, y: 62, w: 72, h: 48 },
  { key: "stomach", view: "front", label: "Stomach / Abdomen", x: 66, y: 114, w: 68, h: 48 },
  { key: "left_arm", view: "front", label: "Left Arm", x: 34, y: 64, w: 26, h: 92 },
  { key: "right_arm", view: "front", label: "Right Arm", x: 140, y: 64, w: 26, h: 92 },
  { key: "legs", view: "front", label: "Legs & Knees", x: 66, y: 168, w: 68, h: 100 },
  { key: "upper_back", view: "back", label: "Upper Back & Shoulders", x: 64, y: 62, w: 72, h: 52 },
  { key: "lower_back", view: "back", label: "Lower Back", x: 66, y: 118, w: 68, h: 46 },
];

export const DURATION_CHIPS = [
  "Today",
  "1-2 days",
  "3-7 days",
  "More than a week",
  "Not sure",
];

export function getSymptomLabel(key: string, lang: string | null | undefined): string {
  const found = SYMPTOM_OPTIONS.find((s) => s.key === key);
  if (!found) return key;
  const resolved: SupportedIntakeLang =
    lang === "mr-IN" || lang === "hi-IN" || lang === "en-IN" ? lang : "en-IN";
  return found.labels[resolved];
}

export function formatAccessCode(code: string | null | undefined): string {
  if (!code) return "";
  const clean = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  if (clean.length === 8) {
    return `${clean.slice(0, 4)}-${clean.slice(4)}`;
  }
  return clean;
}
