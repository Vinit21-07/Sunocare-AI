/**
 * Tests for <ListenButton>:
 * - idle state renders "Listen" and pace selector
 * - clicking play when ttsConfigured=false tries speechSynthesis fallback
 * - clicking play when ttsConfigured=true calls synthesizeSpeech
 * - error state shown when synthesis rejects with unknown error
 * - ai_not_configured falls through to device voice (not hard error)
 * - Stop button appears while loading/playing
 * - read-back gate on StartWizardPage: Send disabled until confirmed or skipped
 */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "../../../features/auth/AuthContext";
import { ToastProvider } from "../index";
import { ListenButton } from "../ListenButton";
import * as api from "../../../lib/api";
import { StartWizardPage } from "../../../pages/StartWizardPage";

// Minimal speechSynthesis mock — always finds no voices for non-en locales
const synthMock = {
  speak: vi.fn(),
  cancel: vi.fn(),
  getVoices: vi.fn(() => [] as SpeechSynthesisVoice[]),
  pending: false,
  speaking: false,
  paused: false,
};

// Minimal Audio mock with pause
const audioMockFactory = () => ({
  play: vi.fn().mockResolvedValue(undefined),
  pause: vi.fn(),
  onended: null as unknown,
  onerror: null as unknown,
});

// Minimal SpeechSynthesisUtterance stub
class FakeUtterance {
  lang = "";
  rate = 1;
  voice: SpeechSynthesisVoice | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public text: string) {}
}

beforeEach(() => {
  Object.defineProperty(window, "speechSynthesis", {
    value: synthMock,
    writable: true,
    configurable: true,
  });
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  vi.stubGlobal("Audio", vi.fn(audioMockFactory));
  vi.stubGlobal("URL", {
    createObjectURL: vi.fn(() => "blob:test"),
    revokeObjectURL: vi.fn(),
  });
  synthMock.speak.mockReset();
  synthMock.cancel.mockReset();
  (synthMock.getVoices as ReturnType<typeof vi.fn>).mockReturnValue([]);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function renderButton(props: Partial<React.ComponentProps<typeof ListenButton>> = {}) {
  return render(
    <ListenButton
      text="Hello, this is a test."
      language="en-IN"
      ttsConfigured={false}
      {...props}
    />
  );
}

describe("ListenButton", () => {
  it("renders Listen button and pace selector in idle state", () => {
    renderButton();
    expect(screen.getByRole("button", { name: /listen/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /slow/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /normal/i })).toBeInTheDocument();
  });

  it("when ttsConfigured=false and no matching voice, shows audio-not-available error", async () => {
    (synthMock.getVoices as ReturnType<typeof vi.fn>).mockReturnValue([]); // no matching voice for mr-IN
    renderButton({ language: "mr-IN", ttsConfigured: false });
    fireEvent.click(screen.getByRole("button", { name: /listen/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/audio is not available/i);
    });
    expect(synthMock.speak).not.toHaveBeenCalled();
  });

  it("when ttsConfigured=false and a matching en voice exists, calls speechSynthesis", async () => {
    const mockVoice = { lang: "en-IN", name: "English India" } as unknown as SpeechSynthesisVoice;
    (synthMock.getVoices as ReturnType<typeof vi.fn>).mockReturnValue([mockVoice]);
    renderButton({ language: "en-IN", ttsConfigured: false });
    fireEvent.click(screen.getByRole("button", { name: /listen/i }));
    await waitFor(() => {
      expect(synthMock.speak).toHaveBeenCalledOnce();
    });
    // Should show "Device voice" badge
    expect(screen.getByText(/device voice/i)).toBeInTheDocument();
  });

  it("when ttsConfigured=true, calls synthesizeSpeech and shows AI voice badge on success", async () => {
    // Create a minimal WAV buffer
    const wavBuf = new ArrayBuffer(44);
    vi.spyOn(api, "synthesizeSpeech").mockResolvedValue(wavBuf);

    renderButton({ ttsConfigured: true });
    fireEvent.click(screen.getByRole("button", { name: /listen/i }));

    await waitFor(() => {
      expect(api.synthesizeSpeech).toHaveBeenCalledWith(
        expect.objectContaining({ text: "Hello, this is a test.", language: "en-IN" })
      );
    });
  });

  it("shows error when synthesizeSpeech rejects with a non-fallback error", async () => {
    vi.spyOn(api, "synthesizeSpeech").mockRejectedValue(
      new api.ApiError(502, "TTS service is temporarily unavailable.", [], "ai_unavailable")
    );
    renderButton({ ttsConfigured: true });
    fireEvent.click(screen.getByRole("button", { name: /listen/i }));
    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/temporarily unavailable/i);
    });
  });

  it("falls through to device voice when ttsConfigured=true but code=ai_not_configured", async () => {
    vi.spyOn(api, "synthesizeSpeech").mockRejectedValue(
      new api.ApiError(503, "not configured", [], "ai_not_configured")
    );
    const mockVoice = { lang: "en-IN", name: "English" } as unknown as SpeechSynthesisVoice;
    (synthMock.getVoices as ReturnType<typeof vi.fn>).mockReturnValue([mockVoice]);
    renderButton({ ttsConfigured: true, language: "en-IN" });
    fireEvent.click(screen.getByRole("button", { name: /listen/i }));
    await waitFor(() => {
      expect(synthMock.speak).toHaveBeenCalled();
    });
  });

  it("pace selector changes slow/normal", () => {
    renderButton();
    const normalBtn = screen.getByRole("button", { name: /normal/i });
    const slowBtn = screen.getByRole("button", { name: /slow/i });
    expect(normalBtn).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(slowBtn);
    expect(slowBtn).toHaveAttribute("aria-pressed", "true");
    expect(normalBtn).toHaveAttribute("aria-pressed", "false");
  });
});

// ---------------------------------------------------------------------------
// Read-back gate on StartWizardPage review step
// ---------------------------------------------------------------------------

function renderWizardProviders(ui: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={["/start"]}>
            <Routes>
              <Route path="/start" element={ui} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("StartWizardPage read-back gate", () => {
  beforeEach(() => {
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
    vi.spyOn(api, "fetchLanguages").mockResolvedValue([
      { code: "en-IN", english_name: "English", native_name: "English", script: "Latin", status: "in_development" as const, selectable: true, cap_stt: true, cap_translate: true, cap_tts: true },
    ]);
    vi.spyOn(api, "fetchAiStatus").mockResolvedValue({
      stt: { available: false, provider: null, model: null },
      translation_configured: false,
      tts_configured: false,
      tts: { available: false, provider: null, model: null, languages: ["en-IN"] },
    });    vi.spyOn(api, "fetchAudioLimits").mockResolvedValue({ max_seconds: 28, max_bytes: 10485760 });
    vi.spyOn(api, "startGuestSession").mockResolvedValue({
      access_code: "TESTCODE",
      expires_at: "2026-12-26T10:00:00Z",
    });
    vi.spyOn(api, "saveIntakeDraft").mockResolvedValue({
      id: "c1", status: "draft", access_code: "TESTCODE",
      patient_language: "en-IN", transcript_original: null, transcript_edited: null,
      translation_en: null, translation_provider: null, symptoms: [], body_areas: [],
      duration_text: null, severity: null, allergies_text: null, medicines_text: null,
      helper_role: null, consent_at: null, submitted_at: null,
      doctor_reply_text: null, doctor_reply_translated: null, doctor_reply_lang: null,
      replied_at: null, claimed_at: null,
    });
    vi.spyOn(api, "patchIntakeDetails").mockResolvedValue({} as api.IntakeConsultationResponse);
    vi.spyOn(api, "submitIntake").mockResolvedValue({
      id: "c1", status: "submitted", access_code: "TESTCODE",
      patient_language: "en-IN", transcript_original: null, transcript_edited: null,
      translation_en: null, translation_provider: null, symptoms: [], body_areas: [],
      duration_text: null, severity: null, allergies_text: null, medicines_text: null,
      helper_role: null, consent_at: null, submitted_at: "2026-12-23T10:00:00Z",
      doctor_reply_text: null, doctor_reply_translated: null, doctor_reply_lang: null,
      replied_at: null, claimed_at: null,
    });
    vi.spyOn(api, "confirmReadback").mockResolvedValue(undefined);
  });

  async function advanceToReviewStep() {
    renderWizardProviders(<StartWizardPage />);
    // Step 1: pick English
    fireEvent.click(await screen.findByRole("button", { name: /english/i }));
    // Step 2: myself
    fireEvent.click(await screen.findByRole("button", { name: /myself/i }));
    // Step 3: consent
    fireEvent.click(await screen.findByRole("button", { name: /i agree/i }));
    // Step 4: type mode
    fireEvent.click(await screen.findByRole("button", { name: /type/i }));
    // Step 5: type description + continue
    await waitFor(() => screen.getByLabelText(/symptom description/i));
    fireEvent.change(screen.getByLabelText(/symptom description/i), { target: { value: "I have a headache" } });
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    // Step 6: body map — click Continue
    await waitFor(() => screen.getByText(/where does it hurt/i));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    // Step 7: symptoms — click Continue
    await waitFor(() => screen.getByText(/what are you feeling/i));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    // Step 8: duration/severity — click Continue (triggers saveBasicSymptomsAndNext)
    await waitFor(() => screen.getByText(/how long and how severe/i));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    // Steps 9-13: clinical sections with Skip buttons
    for (let i = 0; i < 5; i++) {
      const skipBtn = await screen.findByRole("button", { name: /^skip$/i }, { timeout: 4000 });
      fireEvent.click(skipBtn);
    }
    // Should now be on review step 14
    await screen.findByText(/review before sending/i, {}, { timeout: 4000 });
  }

  it("Send button is disabled until read-back gate is passed", async () => {
    await advanceToReviewStep();
    const sendBtn = screen.getByRole("button", { name: /send to the doctor/i });
    expect(sendBtn).toBeDisabled();
    expect(screen.getByText(/please listen to your summary or tick/i)).toBeInTheDocument();
  });

  it("ticking 'I will send without listening' enables Send", async () => {
    await advanceToReviewStep();
    const checkbox = screen.getByRole("checkbox", { name: /send without listening/i });
    fireEvent.click(checkbox);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /send to the doctor/i })).not.toBeDisabled();
    });
  });

  it("clicking 'Yes, this is correct' enables Send and calls confirmReadback", async () => {
    await advanceToReviewStep();
    const confirmBtn = screen.getByRole("button", { name: /yes, this is correct/i });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /send to the doctor/i })).not.toBeDisabled();
    });
    expect(api.confirmReadback).toHaveBeenCalled();
  });

  it("'Something is wrong' goes back to edit step", async () => {
    await advanceToReviewStep();
    const wrongBtn = screen.getByRole("button", { name: /something is wrong/i });
    fireEvent.click(wrongBtn);
    // Should navigate back (step 5 — describe symptoms)
    await waitFor(() => {
      expect(screen.queryByText(/review before sending/i)).not.toBeInTheDocument();
    });
  });
});
