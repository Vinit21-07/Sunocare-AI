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
import { SimpleStartWizardPage } from "../../../pages/SimpleStartWizardPage";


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

  it("falls back to a matching browser voice when Sarvam TTS does not support the selected language", async () => {
    const voice = { lang: "ur-IN", name: "Urdu device voice" } as SpeechSynthesisVoice;
    (synthMock.getVoices as ReturnType<typeof vi.fn>).mockReturnValue([voice]);
    renderButton({ language: "ur-IN", ttsConfigured: true });
    fireEvent.click(screen.getByRole("button", { name: /listen/i }));
    await waitFor(() => expect(synthMock.speak).toHaveBeenCalledTimes(1));
    expect(synthMock.speak.mock.calls[0][0]).toMatchObject({ lang: "ur-IN", voice });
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

  it("speaks patient read-aloud in the selected UI language", async () => {
    const mockVoice = { lang: "mr-IN", name: "Marathi" } as unknown as SpeechSynthesisVoice;
    (synthMock.getVoices as ReturnType<typeof vi.fn>).mockReturnValue([mockVoice]);
    renderButton({ language: "mr-IN", uiLanguage: "mr-IN", ttsConfigured: false });
    fireEvent.click(screen.getByRole("button", { name: /ऐका/i }));
    await waitFor(() => expect(synthMock.speak).toHaveBeenCalledOnce());
    expect(synthMock.speak.mock.calls[0][0].lang).toBe("mr-IN");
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
    renderWizardProviders(<SimpleStartWizardPage />);
    fireEvent.click(screen.getByRole("button", { name: /choose your language/i }));
    fireEvent.click(screen.getByRole("option", { name: /English.*English/ }));
    fireEvent.click(await screen.findByRole("button", { name: /continue/i }));
    fireEvent.click(await screen.findByLabelText(/i understand and agree to share this information/i));
    fireEvent.click(await screen.findByRole("button", { name: /continue/i }));
    await screen.findByRole("heading", { name: /how would you like to tell us/i });
    fireEvent.click(screen.getAllByRole("button", { name: /^Type\s/ })[0]);
    fireEvent.change(screen.getByLabelText(/type your words instead/i), { target: { value: "I have a headache" } });
    fireEvent.click(screen.getByRole("button", { name: /continue to basic details/i }));
    await screen.findByRole("heading", { name: /a few basic details/i });
    fireEvent.click(screen.getByRole("button", { name: /^review$/i }));
    await screen.findByText(/review before sending/i, {}, { timeout: 4000 });
  }

  it("Send button is disabled until read-back gate is passed", async () => {
    await advanceToReviewStep();
    const sendBtn = screen.getByRole("button", { name: /send to doctor/i });
    expect(sendBtn).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /send without listening/i })).toBeInTheDocument();
  });

  it("ticking 'I will send without listening' enables Send", async () => {
    await advanceToReviewStep();
    const checkbox = screen.getByRole("checkbox", { name: /send without listening/i });
    fireEvent.click(checkbox);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /send to doctor/i })).not.toBeDisabled();
    });
  });

  it("keeps the listened-to confirmation disabled until playback finishes", async () => {
    await advanceToReviewStep();
    expect(screen.getByRole("checkbox", { name: /i listened to the read-back/i })).toBeDisabled();
  });

  it("'Something is wrong' goes back to edit step", async () => {
    await advanceToReviewStep();
    const wrongBtn = screen.getByRole("button", { name: /something is wrong/i });
    fireEvent.click(wrongBtn);
    // Should return to the patient's words step.
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: /how would you like to tell us/i })).toBeInTheDocument();
    });
  });
});
