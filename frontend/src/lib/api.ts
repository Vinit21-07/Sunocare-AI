export interface HealthResponse {
  status: string;
  database: "ok" | "unavailable";
  ai_provider: string;
  ai_configured: boolean;
}

export type UserRole = "patient" | "doctor";

export const AUTH_UNAUTHORIZED_EVENT = "sunocare:auth-unauthorized";

export interface AuthUser {
  id: string;
  full_name: string;
  email: string | null;
  role: UserRole;
  is_guest?: boolean;
  access_code?: string | null;
  speaking_language?: string | null;
  interface_language?: string | null;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  role: UserRole;
  accepted_terms: boolean;
  remember?: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
  remember?: boolean;
}

export interface FieldError {
  field: string;
  message: string;
}

interface ErrorBody {
  detail?: unknown;
  code?: string;
  errors?: FieldError[];
}

export class ApiError extends Error {
  status: number;
  code?: string;
  errors: FieldError[];
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, errors: FieldError[] = [], code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.errors = errors;
    this.fieldErrors = {};
    for (const err of errors) {
      if (err.field && !this.fieldErrors[err.field]) {
        this.fieldErrors[err.field] = err.message;
      }
    }
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000").replace(
  /\/$/,
  ""
);

async function apiErrorFromResponse(response: Response, fallback: string): Promise<ApiError> {
  let body: ErrorBody = {};
  try {
    body = (await response.json()) as ErrorBody;
  } catch {
    body = {};
  }
  const nested = body.detail && typeof body.detail === "object"
    ? body.detail as ErrorBody
    : null;
  const detail = nested?.detail ?? body.detail;
  const message = typeof detail === "string" && detail.length > 0
    ? detail
    : fallback;
  return new ApiError(
    response.status,
    message,
    nested?.errors ?? body.errors ?? [],
    nested?.code ?? body.code
  );
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    if (
      response.status === 401 &&
      path !== "/api/auth/login" &&
      path !== "/api/auth/register" &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
    }
    throw await apiErrorFromResponse(response, `Request failed with status ${response.status}`);
  }

  return (await response.json()) as T;
}

export async function fetchSystemHealth(): Promise<HealthResponse> {
  return requestJson<HealthResponse>("/api/health", { method: "GET" });
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const response = await fetch(`${API_BASE_URL}/api/auth/me`, {
    method: "GET",
    credentials: "include",
    headers: { Accept: "application/json" },
  });

  if (response.status === 401) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event(AUTH_UNAUTHORIZED_EVENT));
    }
    return null;
  }

  if (!response.ok) {
    throw new ApiError(response.status, "Failed to verify session");
  }

  return (await response.json()) as AuthUser;
}

export async function registerAccount(payload: RegisterPayload): Promise<AuthUser> {
  return requestJson<AuthUser>("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function loginAccount(payload: LoginPayload): Promise<AuthUser> {
  return requestJson<AuthUser>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface ChangePasswordPayload {
  current_password: string;
  new_password: string;
}

export async function changeDoctorPassword(payload: ChangePasswordPayload): Promise<{ detail: string }> {
  return requestJson<{ detail: string }>("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export type ConsultationStatus = "draft" | "submitted" | "reviewed" | "replied";

export interface RecentConsultation {
  id: string;
  status: ConsultationStatus;
  created_at: string;
}

export interface PatientDashboardResponse {
  user: {
    full_name: string;
  };
  profile_complete: boolean;
  preferred_language: string | null;
  counts: {
    total: number;
    draft: number;
    submitted: number;
    reviewed: number;
  };
  recent_consultations: RecentConsultation[];
}

export type LanguageStatus = "in_development" | "tested" | "planned";

export interface LanguageItem {
  code: string;
  english_name: string;
  native_name: string;
  script: string;
  status: LanguageStatus;
  selectable: boolean;
  cap_stt: boolean;
  cap_translate: boolean;
  cap_tts: boolean;
}

export interface PatientProfile {
  full_name: string;
  email: string;
  preferred_language: string | null;
  date_of_birth: string | null;
  profile_complete: boolean;
}

export interface PatientProfileUpdatePayload {
  full_name: string;
  preferred_language: string;
  date_of_birth: string | null;
}

export interface AudioCheckResponse {
  duration_seconds: number;
  original_format: string;
  original_size_bytes: number;
  normalized: {
    format: string;
    sample_rate: number;
    channels: number;
    size_bytes: number;
  };
  too_quiet: boolean;
  mean_volume_db: number;
  max_volume_db: number;
}

export interface AudioLimitsResponse {
  max_seconds: number;
  max_bytes: number;
}

export interface AiStatusResponse {
  stt: {
    available: boolean;
    provider: string | null;
    model: string | null;
  };
  translation_configured: boolean;
  tts_configured: boolean;
  tts: {
    available: boolean;
    provider: string | null;
    model: string | null;
    languages: string[];
  };
}

export interface TranslatePayload {
  text: string;
  source_language: string;
  target_language: string;
}

export interface TranslateResponse {
  original_text: string;
  translated_text: string;
  provider: string;
  model: string;
  ai_generated: boolean;
  warnings: string[];
}

export interface TranscribeResponse {
  transcript: string;
  empty: boolean;
  language_code: string;
  provider: string;
  model: string;
  request_id: string | null;
  duration_seconds: number;
  ai_generated: boolean;
  seq?: number | null;
}

export interface TranscribeOptions {
  language?: string;
  consultationId?: string;
  sessionId?: string;
  seq?: number;
}

export interface PatientReplyResponse {
  text: string | null;
  text_language: string | null;
  translated_text: string | null;
  translated_language: string | null;
  translation_failed?: boolean;
  advice_level: string | null;
  followup_text: string | null;
  notice: string;
  replied_at: string | null;
  files: ConsultationFileMeta[];
}

export interface DoctorQueueItem {
  id: string;
  patient_name: string;
  patient_language: string | null;
  symptoms: string[] | null;
  status: ConsultationStatus;
  submitted_at: string | null;
}

export interface DoctorQueuePage {
  items: DoctorQueueItem[];
  next_cursor: string | null;
}

export interface DoctorActivityPoint {
  date: string;
  submitted_count: number;
}

export interface DoctorDashboardResponse {
  user: {
    full_name: string;
  };
  counts: {
    open: number;
    mine: number;
    awaiting_review: number;
    reviewed: number;
    replied: number;
    patients: number;
  };
  queue: DoctorQueueItem[];
  recent_reviewed: DoctorQueueItem[];
  activity: DoctorActivityPoint[];
}

export interface GuestSessionResponse {
  access_code: string;
  expires_at: string;
}

export interface IntakeDraftPayload {
  patient_language?: string | null;
  helper_role?: "self" | "caregiver" | null;
  consent_accepted?: boolean;
  voice_listen_consent?: boolean;
  transcript_original?: string | null;
  transcript_edited?: string | null;
  translation_en?: string | null;
  translation_provider?: string | null;
  symptoms?: string[] | null;
  body_areas?: string[] | null;
  duration_text?: string | null;
  severity?: number | null;
  allergies_text?: string | null;
  medicines_text?: string | null;
}

export interface ExtractedPatientFact {
  category: "symptom" | "duration" | "negation" | "medicines" | "allergies";
  value: string;
  quote: string;
}

export interface IntakeConsultationResponse {
  id: string;
  status: ConsultationStatus;
  access_code: string | null;
  patient_language: string | null;
  helper_role: string | null;
  consent_at: string | null;
  transcript_original: string | null;
  transcript_edited: string | null;
  translation_en: string | null;
  translation_provider: string | null;
  symptoms: string[] | null;
  body_areas: string[] | null;
  duration_text: string | null;
  severity: number | null;
  allergies_text: string | null;
  medicines_text: string | null;
  submitted_at: string | null;
  extracted_facts?: ExtractedPatientFact[] | null;
  patient_facts_confirmed_at?: string | null;
  translation_warnings?: string[];
  doctor_reply_text: string | null;
  doctor_reply_translated: string | null;
  doctor_reply_lang: string | null;
  replied_at: string | null;
  claimed_at: string | null;
  intake_details?: IntakeDetailsData | null;
  callback_consent?: boolean;
  doctor_advice_level?: string | null;
  doctor_followup_text?: string | null;
  doctor_reply_notice?: string;
}

export interface ConsultationFileMeta {
  id: string;
  kind: string;
  doc_date_text: string | null;
  filename_safe: string;
  mime: string;
  size_bytes: number;
  created_at: string;
}

export interface DoctorQuestionItem {
  id: string;
  question_text: string;
  answer_text: string | null;
  asked_at: string;
  answered_at: string | null;
}

export interface IntakeDetailsData {
  schema_version?: number;
  about_you?: {
    preferred_name?: string | null;
    age_years?: number | null;
    age_group?: string | null;
    sex?: string | null;
    weight_kg?: number | null;
    weight_known?: boolean | null;
    height_cm?: number | null;
    height_known?: boolean | null;
    callback_consent?: boolean | null;
    callback_phone?: string | null;
  };
  problem_details?: {
    onset?: string | null;
    started_date_text?: string | null;
    course?: string | null;
    triggers_relief?: string | null;
    similar_before?: string | null;
    recent_injury?: string | null;
    home_contacts_ill?: string | null;
    fever_measured?: string | null;
  };
  health_history?: {
    conditions_status?: string | null;
    conditions?: string[];
    conditions_other?: string | null;
    past_surgeries?: string | null;
    past_surgeries_text?: string | null;
    pregnancy_status?: string | null;
    tobacco?: string | null;
    alcohol?: string | null;
    family_history_status?: string | null;
    family_history?: string[];
    family_history_other?: string | null;
  };
  medicines_allergies?: {
    medicines_status?: string | null;
    medicines?: Array<{
      name: string;
      dose_text?: string | null;
      frequency?: string | null;
      since_text?: string | null;
      still_taking?: string | null;
      kind?: string | null;
      file_id?: string | null;
    }>;
    allergies_status?: string | null;
    allergies?: Array<{
      kind?: string | null;
      substance: string;
      reaction?: string | null;
    }>;
  };
  readings?: {
    temperature_value?: number | null;
    temperature_unit?: "C" | "F" | null;
    pulse_bpm?: number | null;
    bp_systolic?: number | null;
    bp_diastolic?: number | null;
    spo2_percent?: number | null;
    sugar_value?: number | null;
    sugar_unit?: "mg_dl" | "mmol_l" | null;
    sugar_timing?: string | null;
    measured_when?: string | null;
  };
}

export interface IntakeStatusResponse {
  id: string | null;
  status: ConsultationStatus | null;
  access_code: string | null;
  patient_language: string | null;
  submitted_at: string | null;
  claimed_at: string | null;
  doctor_advice_level?: string | null;
  doctor_followup_text?: string | null;
  doctor_reply_text: string | null;
  doctor_reply_translated: string | null;
  doctor_reply_lang: string | null;
  doctor_reply_source_lang?: string | null;
  doctor_reply_notice?: string;
  replied_at: string | null;
  reply_unseen?: boolean;
  questions?: DoctorQuestionItem[];
}

export interface DoctorConsultationDetail {
  id: string;
  doctor_id: string | null;
  status: ConsultationStatus;
  patient_language: string | null;
  helper_role: string | null;
  transcript_original: string | null;
  transcript_edited: string | null;
  translation_en: string | null;
  translation_provider: string | null;
  symptoms: string[] | null;
  body_areas: string[] | null;
  duration_text: string | null;
  severity: number | null;
  allergies_text: string | null;
  medicines_text: string | null;
  consent_at: string | null;
  submitted_at: string | null;
  claimed_at: string | null;
  extracted_facts?: ExtractedPatientFact[] | null;
  patient_facts_confirmed_at?: string | null;
  doctor_facts_approved_at?: string | null;
  intake_details?: IntakeDetailsData | null;
  callback_consent?: boolean;
  callback_phone?: string | null;
  doctor_note: string | null;
  doctor_advice_level?: string | null;
  doctor_followup_text?: string | null;
  doctor_reply_text: string | null;
  doctor_reply_translated: string | null;
  doctor_reply_lang: string | null;
  doctor_reply_translation_failed?: boolean;
  doctor_reply_source_lang?: string | null;
  doctor_reply_notice?: string;
  doctor_attested_at?: string | null;
  voice_listen_consent?: boolean;
  replied_at: string | null;
  files?: ConsultationFileMeta[];
  questions?: DoctorQuestionItem[];
}

export async function logoutAccount(): Promise<void> {
  await requestJson<{ detail: string }>("/api/auth/logout", {
    method: "POST",
  });
}

export async function logoutAllAccounts(): Promise<void> {
  await requestJson<{ detail: string }>("/api/auth/logout-all", {
    method: "POST",
  });
}

export async function fetchPatientDashboard(): Promise<PatientDashboardResponse> {
  return requestJson<PatientDashboardResponse>("/api/patient/dashboard", {
    method: "GET",
  });
}

export async function fetchDoctorDashboard(): Promise<DoctorDashboardResponse> {
  return requestJson<DoctorDashboardResponse>("/api/doctor/dashboard", {
    method: "GET",
  });
}

export async function fetchLanguages(): Promise<LanguageItem[]> {
  return requestJson<LanguageItem[]>("/api/languages", {
    method: "GET",
  });
}

export async function fetchPatientProfile(): Promise<PatientProfile> {
  return requestJson<PatientProfile>("/api/patient/profile", {
    method: "GET",
  });
}

export async function updatePatientProfile(
  payload: PatientProfileUpdatePayload
): Promise<PatientProfile> {
  return requestJson<PatientProfile>("/api/patient/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function checkAudio(blob: Blob, filename = "recording.webm"): Promise<AudioCheckResponse> {
  const formData = new FormData();
  formData.append("audio", blob, filename);

  const response = await fetch(`${API_BASE_URL}/api/audio/check`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  if (!response.ok) {
    throw await apiErrorFromResponse(response, `Audio check failed with status ${response.status}`);
  }

  return (await response.json()) as AudioCheckResponse;
}

export async function fetchAudioLimits(): Promise<AudioLimitsResponse> {
  return requestJson<AudioLimitsResponse>("/api/audio/limits", { method: "GET" });
}

export async function fetchAiStatus(): Promise<AiStatusResponse> {
  return requestJson<AiStatusResponse>("/api/ai/status", { method: "GET" });
}

export async function translateText(payload: TranslatePayload): Promise<TranslateResponse> {
  return requestJson<TranslateResponse>("/api/translate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function startGuestSession(
  language?: string,
  website = ""
): Promise<GuestSessionResponse> {
  return requestJson<GuestSessionResponse>("/api/guest/start", {
    method: "POST",
    body: JSON.stringify({ language: language ?? null, website }),
  });
}

export async function resumeGuestSession(accessCode: string): Promise<GuestSessionResponse> {
  return requestJson<GuestSessionResponse>("/api/guest/resume", {
    method: "POST",
    body: JSON.stringify({ access_code: accessCode }),
  });
}

export async function saveIntakeDraft(
  payload: IntakeDraftPayload
): Promise<IntakeConsultationResponse> {
  return requestJson<IntakeConsultationResponse>("/api/intake/draft", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function submitIntake(idempotencyKey?: string): Promise<IntakeConsultationResponse> {
  return requestJson<IntakeConsultationResponse>("/api/intake/submit", {
    method: "POST",
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
  });
}

export async function fetchIntakeStatus(): Promise<IntakeStatusResponse> {
  return requestJson<IntakeStatusResponse>("/api/intake/status", {
    method: "GET",
  });
}

export async function fetchDoctorQueue(
  scope: "open" | "mine" | "replied",
  cursor?: string | null,
  limit = 50
): Promise<DoctorQueuePage> {
  const params = new URLSearchParams({ scope, limit: String(limit) });
  if (cursor) params.set("cursor", cursor);
  return requestJson<DoctorQueuePage>(`/api/doctor/queue?${params.toString()}`, {
    method: "GET",
  });
}

export async function fetchDoctorConsultationDetail(
  id: string
): Promise<DoctorConsultationDetail> {
  return requestJson<DoctorConsultationDetail>(`/api/doctor/consultations/${id}`, {
    method: "GET",
  });
}

export async function claimConsultation(id: string): Promise<DoctorConsultationDetail> {
  return requestJson<DoctorConsultationDetail>(`/api/doctor/consultations/${id}/claim`, {
    method: "POST",
  });
}

export async function reviewConsultation(
  id: string,
  doctorNote: string
): Promise<DoctorConsultationDetail> {
  return requestJson<DoctorConsultationDetail>(`/api/doctor/consultations/${id}/review`, {
    method: "POST",
    body: JSON.stringify({ doctor_note: doctorNote }),
  });
}

export async function replyToConsultation(
  id: string,
  text: string,
  adviceLevel = "not_selected",
  followupText?: string,
  options: {
    textLanguage?: string;
    translatedText?: string | null;
    translatedLanguage?: string | null;
    attested?: boolean;
    fileIds?: string[];
    idempotencyKey?: string;
  } = {}
): Promise<DoctorConsultationDetail> {
  return requestJson<DoctorConsultationDetail>(`/api/doctor/consultations/${id}/reply`, {
    method: "POST",
    headers: options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : undefined,
    body: JSON.stringify({
      text,
      advice_level: adviceLevel,
      followup_text: followupText || null,
      text_language: options.textLanguage ?? "en-IN",
      translated_text: options.translatedText ?? null,
      translated_language: options.translatedLanguage ?? null,
      attested: options.attested ?? false,
      file_ids: options.fileIds ?? [],
    }),
  });
}

export async function patchIntakeDetails(
  payload: Omit<IntakeDetailsData, "schema_version">
): Promise<IntakeConsultationResponse> {
  return requestJson<IntakeConsultationResponse>("/api/intake/details", {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function uploadIntakeFile(
  file: File | Blob,
  kind: string,
  docDateText?: string
): Promise<ConsultationFileMeta> {
  const formData = new FormData();
  formData.append("file", file, file instanceof File ? file.name : "upload.jpg");
  formData.append("kind", kind);
  if (docDateText) {
    formData.append("doc_date_text", docDateText);
  }
  const response = await fetch(`${API_BASE_URL}/api/intake/files`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(response, "File upload failed");
  }
  return (await response.json()) as ConsultationFileMeta;
}

export async function fetchIntakeFiles(): Promise<ConsultationFileMeta[]> {
  return requestJson<ConsultationFileMeta[]>("/api/intake/files", { method: "GET" });
}

export function getIntakeFileUrl(fileId: string): string {
  return `${API_BASE_URL}/api/intake/files/${fileId}`;
}

export async function deleteIntakeFile(fileId: string): Promise<void> {
  const response = await fetch(`${API_BASE_URL}/api/intake/files/${fileId}`, {
    method: "DELETE",
    credentials: "include",
  });
  if (!response.ok) {
    throw new ApiError(response.status, "Failed to delete file");
  }
}

export async function answerIntakeQuestion(
  questionId: string,
  text: string
): Promise<DoctorQuestionItem> {
  return requestJson<DoctorQuestionItem>(`/api/intake/questions/${questionId}/answer`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export async function askDoctorQuestion(
  consultationId: string,
  text: string
): Promise<DoctorQuestionItem> {
  return requestJson<DoctorQuestionItem>(`/api/doctor/consultations/${consultationId}/questions`, {
    method: "POST",
    body: JSON.stringify({ text }),
  });
}

export function getDoctorFileUrl(consultationId: string, fileId: string): string {
  return `${API_BASE_URL}/api/doctor/consultations/${consultationId}/files/${fileId}`;
}

export function getPatientReplyFileUrl(fileId: string): string {
  return `${API_BASE_URL}/api/intake/reply-files/${fileId}`;
}

export async function fetchPatientReply(): Promise<PatientReplyResponse> {
  return requestJson<PatientReplyResponse>("/api/intake/reply", { method: "GET" });
}

export async function fetchPatientReplyFile(fileId: string): Promise<Blob> {
  const response = await fetch(getPatientReplyFileUrl(fileId), {
    method: "GET",
    credentials: "include",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new ApiError(response.status, "Reply file could not be loaded.");
  }
  return response.blob();
}

export async function setDoctorInterfaceLanguage(language: string): Promise<void> {
  await requestJson<{ interface_language: string }>("/api/auth/interface-language", {
    method: "PUT",
    body: JSON.stringify({ language }),
  });
}

export async function setDoctorSpeakingLanguage(language: string): Promise<void> {
  await requestJson<{ speaking_language: string }>("/api/auth/speaking-language", {
    method: "PUT",
    body: JSON.stringify({ language }),
  });
}

export async function uploadPatientVoice(blob: Blob): Promise<ConsultationFileMeta> {
  const formData = new FormData();
  formData.append("audio", blob, "patient-voice.webm");
  const response = await fetch(`${API_BASE_URL}/api/intake/audio`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(response, "Voice upload failed");
  }
  return (await response.json()) as ConsultationFileMeta;
}

export async function uploadDoctorReplyFile(
  consultationId: string,
  file: Blob,
  kind: "rx_voice" | "rx_image",
  filename: string
): Promise<ConsultationFileMeta> {
  const formData = new FormData();
  formData.append("file", file, filename);
  formData.append("kind", kind);
  const response = await fetch(`${API_BASE_URL}/api/doctor/consultations/${consultationId}/reply-files`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });
  if (!response.ok) {
    throw await apiErrorFromResponse(response, "Reply file upload failed");
  }
  return (await response.json()) as ConsultationFileMeta;
}

export async function transcribeAudio(
  blob: Blob,
  filename = "recording.webm",
  options: TranscribeOptions = {}
): Promise<TranscribeResponse> {
  const formData = new FormData();
  formData.append("audio", blob, filename);
  if (options.language) formData.append("language", options.language);
  if (options.consultationId) formData.append("consultation_id", options.consultationId);
  if (options.sessionId) formData.append("session_id", options.sessionId);
  if (options.seq !== undefined) formData.append("seq", String(options.seq));

  const response = await fetch(`${API_BASE_URL}/api/audio/transcribe`, {
    method: "POST",
    credentials: "include",
    body: formData,
  });

  if (!response.ok) {
    throw await apiErrorFromResponse(response, `Transcription failed with status ${response.status}`);
  }

  return (await response.json()) as TranscribeResponse;
}

export interface TTSPayload {
  text: string;
  language: string;
  pace?: number;
}

/**
 * Synthesize speech via POST /api/tts.
 * Returns raw WAV bytes as an ArrayBuffer — never stored server-side.
 * Caller is responsible for creating and revoking an object URL.
 */
export async function synthesizeSpeech(payload: TTSPayload): Promise<ArrayBuffer> {
  const response = await fetch(`${API_BASE_URL}/api/tts`, {
    method: "POST",
    credentials: "include",
    headers: {
      Accept: "audio/wav",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw await apiErrorFromResponse(response, `TTS request failed with status ${response.status}`);
  }

  return response.arrayBuffer();
}

export async function extractPatientFacts(): Promise<IntakeConsultationResponse> {
  return requestJson<IntakeConsultationResponse>("/api/intake/facts/extract", { method: "POST" });
}

export async function confirmPatientFacts(): Promise<IntakeConsultationResponse> {
  return requestJson<IntakeConsultationResponse>("/api/intake/facts/confirm", { method: "POST" });
}

export async function approvePatientFacts(id: string): Promise<DoctorConsultationDetail> {
  return requestJson<DoctorConsultationDetail>(`/api/doctor/consultations/${id}/facts/approve`, { method: "POST" });
}

export async function confirmReadback(): Promise<void> {
  await requestJson<{ readback_confirmed_at: string }>("/api/tts/readback-confirm", {
    method: "POST",
    body: JSON.stringify({ confirmed: true }),
  });
}
