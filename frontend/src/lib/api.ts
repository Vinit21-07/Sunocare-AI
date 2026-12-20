export interface HealthResponse {
  status: string;
  database: "ok" | "unavailable";
  ai_provider: string;
  ai_configured: boolean;
}

export type UserRole = "patient" | "doctor";

export interface AuthUser {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
}

export interface RegisterPayload {
  full_name: string;
  email: string;
  password: string;
  role: UserRole;
  accepted_terms: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface FieldError {
  field: string;
  message: string;
}

interface ErrorBody {
  detail?: string;
  errors?: FieldError[];
}

export class ApiError extends Error {
  status: number;
  errors: FieldError[];
  fieldErrors: Record<string, string>;

  constructor(status: number, message: string, errors: FieldError[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
    this.fieldErrors = {};
    for (const err of errors) {
      if (err.field && !this.fieldErrors[err.field]) {
        this.fieldErrors[err.field] = err.message;
      }
    }
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://localhost:8000").replace(
  /\/$/,
  ""
);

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
    let body: ErrorBody = {};
    try {
      body = (await response.json()) as ErrorBody;
    } catch {
      body = {};
    }
    throw new ApiError(
      response.status,
      body.detail || `Request failed with status ${response.status}`,
      body.errors ?? []
    );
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

export type ConsultationStatus = "draft" | "submitted" | "reviewed";

export interface RecentConsultation {
  id: string;
  status: ConsultationStatus;
  created_at: string;
}

export interface PatientDashboardResponse {
  user: {
    full_name: string;
  };
  counts: {
    total: number;
    draft: number;
    submitted: number;
    reviewed: number;
  };
  recent_consultations: RecentConsultation[];
}

export interface DoctorQueueItem {
  id: string;
  patient_name: string;
  status: ConsultationStatus;
  submitted_at: string | null;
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
    awaiting_review: number;
    reviewed: number;
    patients: number;
  };
  queue: DoctorQueueItem[];
  recent_reviewed: DoctorQueueItem[];
  activity: DoctorActivityPoint[];
}

export async function logoutAccount(): Promise<void> {
  await requestJson<{ detail: string }>("/api/auth/logout", {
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
