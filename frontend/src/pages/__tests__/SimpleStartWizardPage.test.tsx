import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components/ui";
import { AuthProvider } from "../../features/auth/AuthContext";
import { SimpleStartWizardPage } from "../SimpleStartWizardPage";
import * as api from "../../lib/api";

function renderWizard() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={["/start"]}>
            <SimpleStartWizardPage />
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

afterEach(() => vi.restoreAllMocks());

describe("simple patient start flow", () => {
  it("shows basic details immediately after speaking and gates review before sending", async () => {
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
    vi.spyOn(api, "startGuestSession").mockResolvedValue({ access_code: "ABCD2345", expires_at: "2026-12-26T10:00:00Z" });
    vi.spyOn(api, "fetchAiStatus").mockResolvedValue({
      stt: { available: false, provider: null, model: null },
      translation_configured: false,
      tts_configured: false,
      tts: { available: false, provider: null, model: null, languages: [] },
    });
    vi.spyOn(api, "fetchIntakeFiles").mockResolvedValue([]);
    vi.spyOn(api, "saveIntakeDraft").mockResolvedValue({
      id: "consultation-1",
      status: "draft",
      access_code: "ABCD2345",
      patient_language: "en-IN",
      claimed_at: null,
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
    });
    vi.spyOn(api, "patchIntakeDetails").mockResolvedValue({} as never);

    renderWizard();
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(await screen.findByRole("heading", { name: /before you begin/i })).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/i understand and agree/i));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(await screen.findByRole("heading", { name: /tell us in your own words/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /type instead/i }));
    fireEvent.change(screen.getByLabelText(/type your words instead/i), { target: { value: "My head hurts." } });
    fireEvent.click(screen.getByRole("button", { name: /continue to basic details/i }));
    expect(await screen.findByRole("heading", { name: /a few basic details/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/describe your problem/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^review/i }));
    expect(await screen.findByRole("heading", { name: /review before sending/i })).toBeInTheDocument();
    expect(screen.getByText("My head hurts.")).toBeInTheDocument();
    const sendButton = screen.getByRole("button", { name: /send to doctor/i });
    expect(sendButton).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/send without listening/i));
    await waitFor(() => expect(sendButton).toBeEnabled());
  });
});