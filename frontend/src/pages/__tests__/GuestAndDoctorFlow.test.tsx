import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components/ui";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { DoctorConsultationDetailPage } from "../DoctorConsultationDetailPage";
import { RegisterPage } from "../RegisterPage";
import { StartWizardPage } from "../StartWizardPage";
import { TrackReplyPage } from "../TrackReplyPage";

function renderWithProviders(initialPath: string, ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
  vi.spyOn(api, "fetchLanguages").mockResolvedValue([
    {
      code: "en-IN",
      english_name: "English",
      native_name: "English",
      script: "Latin",
      status: "in_development",
      selectable: true,
      cap_stt: true,
      cap_translate: true,
      cap_tts: true,
    },
    {
      code: "mr-IN",
      english_name: "Marathi",
      native_name: "मराठी",
      script: "Devanagari",
      status: "in_development",
      selectable: true,
      cap_stt: true,
      cap_translate: true,
      cap_tts: true,
    },
    {
      code: "ta-IN",
      english_name: "Tamil",
      native_name: "தமிழ்",
      script: "Tamil",
      status: "planned",
      selectable: false,
      cap_stt: false,
      cap_translate: false,
      cap_tts: false,
    },
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("Guest & Doctor Flow", () => {
  it("RegisterPage is doctor-only and shows prototype warning", () => {
    renderWithProviders(
      "/register",
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>
    );

    expect(screen.getByRole("heading", { name: /create a doctor account/i })).toBeInTheDocument();
    expect(screen.getByText(/prototype: doctor accounts are not identity-verified/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^patient$/i })).not.toBeInTheDocument();
  });

  it("StartWizardPage shows emergency strip, starts guest session on language click, and requires consent", async () => {
    vi.spyOn(api, "startGuestSession").mockResolvedValue({
      access_code: "ABCD2345",
      expires_at: "2026-12-26T10:00:00Z",
    });
    vi.spyOn(api, "saveIntakeDraft").mockResolvedValue({
      id: "c1",
      status: "draft",
      access_code: "ABCD2345",
      patient_language: "mr-IN",
      transcript_original: null,
      transcript_edited: null,
      translation_en: null,
      translation_provider: null,
      symptoms: [],
      body_areas: [],
      duration_text: null,
      severity: null,
      allergies_text: null,
      medicines_text: null,
      helper_role: null,
      consent_at: null,
      submitted_at: null,
      doctor_reply_text: null,
      doctor_reply_translated: null,
      doctor_reply_lang: null,
      replied_at: null,
      claimed_at: null,
    });

    renderWithProviders(
      "/start",
      <Routes>
        <Route path="/start" element={<StartWizardPage />} />
      </Routes>
    );

    expect(screen.getByText(/emergency\? call 112 now/i)).toBeInTheDocument();
    const marathiBtn = await screen.findByRole("button", { name: /मराठी/i });
    fireEvent.click(marathiBtn);

    await waitFor(() => {
      expect(api.startGuestSession).toHaveBeenCalledWith("mr-IN", "");
    });

    // Step 2: Who is describing
    expect(await screen.findByText(/who is describing/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /myself/i }));

    // Step 3: Consent
    expect(await screen.findByText(/before we begin/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /i agree/i })).toBeInTheDocument();
  });

  it("TrackReplyPage resumes guest session by access code and displays reply", async () => {
    vi.spyOn(api, "resumeGuestSession").mockResolvedValue({
      access_code: "ABCD2345",
      expires_at: "2026-12-26T10:00:00Z",
    });
    vi.spyOn(api, "fetchIntakeStatus").mockResolvedValue({
      id: "c1",
      status: "replied",
      access_code: "ABCD2345",
      patient_language: "mr-IN",
      submitted_at: "2026-12-23T09:00:00Z",
      claimed_at: "2026-12-23T09:15:00Z",
      doctor_reply_text: "Please drink water and visit tomorrow.",
      doctor_reply_translated: "कृपया पाणी प्या आणि उद्या या.",
      doctor_reply_lang: "mr-IN",
      replied_at: "2026-12-23T10:00:00Z",
    });

    renderWithProviders(
      "/track",
      <Routes>
        <Route path="/track" element={<TrackReplyPage />} />
      </Routes>
    );

    fireEvent.change(screen.getByLabelText(/access code/i), {
      target: { value: "ABCD-2345" },
    });
    fireEvent.click(screen.getByRole("button", { name: /check status/i }));

    expect(await screen.findByText(/please drink water and visit tomorrow/i)).toBeInTheDocument();
    expect(screen.getByText(/कृपया पाणी प्या आणि उद्या या/i)).toBeInTheDocument();
  });

  it("DoctorConsultationDetailPage renders original words, AI badge, neutral chest pain chip, and claim button", async () => {
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue({
      id: "d1",
      full_name: "Dr. Priya Deshmukh",
      email: "doc@example.com",
      role: "doctor",
    });
    vi.spyOn(api, "fetchAiStatus").mockResolvedValue({
      stt: { available: false, provider: null, model: null },
      translation_configured: false,
      tts_configured: false,
      tts: { available: false, provider: null, model: null, languages: [] },
    });
    vi.spyOn(api, "setDoctorSpeakingLanguage").mockResolvedValue();
    vi.spyOn(api, "fetchDoctorConsultationDetail").mockResolvedValue({
      id: "c1",
      doctor_id: "d1",
      status: "submitted",
      submitted_at: "2026-12-23T09:00:00Z",
      claimed_at: null,
      patient_language: "mr-IN",
      transcript_original: "छातीत दुखत आहे",
      transcript_edited: null,
      translation_en: "I have chest pain",
      translation_provider: "sarvam",
      symptoms: ["chest_pain"],
      body_areas: ["chest"],
      duration_text: "Today",
      severity: 7,
      allergies_text: null,
      medicines_text: null,
      helper_role: "self",
      consent_at: "2026-12-23T08:55:00Z",
      doctor_note: null,
      doctor_reply_text: null,
      doctor_reply_translated: null,
      doctor_reply_lang: null,
      replied_at: null,
    });

    renderWithProviders(
      "/doctor/consultations/c1",
      <Routes>
        <Route path="/doctor/consultations/:id" element={<DoctorConsultationDetailPage />} />
      </Routes>
    );

    expect(await screen.findByText("छातीत दुखत आहे")).toBeInTheDocument();
    expect(screen.getByText("I have chest pain")).toBeInTheDocument();
    expect(screen.getByText(/patient selected: chest pain \/ breathless/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /claim consultation/i })).toBeInTheDocument();
    expect(screen.getAllByText(/not stated/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByLabelText(/your dictation language/i)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/your reply text/i), { target: { value: "Please arrange a review." } });
    const sendReply = screen.getByRole("button", { name: /send reply/i });
    expect(sendReply).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/this is my own advice as a medical practitioner/i));
    expect(sendReply).toBeEnabled();
  });
});
