import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components/ui";
import { AuthProvider } from "../../features/auth/AuthContext";
import { SimpleStartWizardPage } from "../SimpleStartWizardPage";
import * as api from "../../lib/api";
import { getPatientStrings } from "../../content/patientLanguage";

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
    const aiStatusSpy = vi.spyOn(api, "fetchAiStatus").mockResolvedValue({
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
    const detailsSpy = vi.spyOn(api, "patchIntakeDetails").mockResolvedValue({} as never);
    const submitSpy = vi.spyOn(api, "submitIntake").mockResolvedValue({
      id: "consultation-1",
      status: "submitted",
      access_code: "ABCD2345",
    } as never);

    const text = getPatientStrings("en-IN");
    renderWizard();
    fireEvent.click(screen.getByRole("button", { name: /choose your language/i }));
    fireEvent.click(screen.getByRole("option", { name: /English.*English/ }));
    expect(aiStatusSpy).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(await screen.findByRole("heading", { name: /before you begin/i })).toBeInTheDocument();
    await waitFor(() => expect(aiStatusSpy).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByLabelText(/i understand and agree/i));
    fireEvent.click(screen.getByRole("button", { name: /continue/i }));
    expect(await screen.findByRole("heading", { name: text.wizard.intakeModeTitle })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(`^${text.wizard.modeType}\\s`) })[0]);
    fireEvent.change(screen.getByLabelText(text.wizard.typeWords), { target: { value: "My head hurts." } });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(text.wizard.continueDetails) }));
    expect(await screen.findByRole("heading", { name: /a few basic details/i })).toBeInTheDocument();
    expect(screen.queryByLabelText(/describe your problem/i)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/preferred name/i), { target: { value: "Asha" } });
    fireEvent.change(screen.getByLabelText("Age (optional)"), { target: { value: "42" } });
    fireEvent.click(screen.getByRole("button", { name: "Female" }));
    fireEvent.click(screen.getByRole("button", { name: "I do not know my weight" }));
    fireEvent.click(screen.getByRole("button", { name: "I do not know my height" }));
    fireEvent.click(screen.getByRole("button", { name: "None known" }));
    fireEvent.click(screen.getByRole("button", { name: "Not taking any" }));
    fireEvent.click(screen.getByRole("button", { name: /did not measure/i }));

    fireEvent.click(screen.getByRole("button", { name: /^review/i }));
    expect(await screen.findByRole("heading", { name: /review before sending/i })).toBeInTheDocument();
    expect(screen.getByText("My head hurts.")).toBeInTheDocument();
    expect(screen.getByText("Asha")).toBeInTheDocument();
    expect(screen.getByText("I do not know my weight")).toBeInTheDocument();
    expect(screen.getByText("I do not know my height")).toBeInTheDocument();
    expect(screen.getByText("None known")).toBeInTheDocument();
    expect(screen.getByText("Not taking any")).toBeInTheDocument();
    expect(screen.getByText("Do not know / did not measure")).toBeInTheDocument();
    const sendButton = screen.getByRole("button", { name: /send to doctor/i });
    expect(sendButton).toBeDisabled();

    fireEvent.click(screen.getByLabelText(/send without listening/i));
    await waitFor(() => expect(sendButton).toBeEnabled());
    fireEvent.click(sendButton);
    expect(await screen.findByText("ABCD-2345")).toBeInTheDocument();
    expect(submitSpy).toHaveBeenCalledOnce();
    expect(detailsSpy).toHaveBeenCalledWith(expect.objectContaining({
      about_you: expect.objectContaining({
        preferred_name: "Asha",
        age_years: 42,
        sex: "female",
        weight_known: false,
        height_known: false,
      }),
      readings: { measured_when: "not_measured" },
    }));
  });

  it.each([
    { language: "hi-IN", chooserLabel: "Hindi|हिन्दी" },
    { language: "mr-IN", chooserLabel: "Marathi|मराठी" },
  ])("completes the patient flow in $language", async ({ language }) => {
    const labels = getPatientStrings(language);
    window.localStorage.clear();
    window.localStorage.setItem("sunocare_patient_language", language);
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
    vi.spyOn(api, "startGuestSession").mockResolvedValue({ access_code: "ABCD2345", expires_at: "2026-12-26T10:00:00Z" });
    vi.spyOn(api, "fetchAiStatus").mockResolvedValue({
      stt: { available: false, provider: null, model: null },
      translation_configured: false,
      tts_configured: false,
      tts: { available: false, provider: null, model: null, languages: [] },
    });
    vi.spyOn(api, "fetchIntakeFiles").mockResolvedValue([]);
    vi.spyOn(api, "extractPatientFacts").mockResolvedValue({ extracted_facts: [], translation_warnings: [] } as never);
    vi.spyOn(api, "saveIntakeDraft").mockResolvedValue({
      id: "consultation-1",
      status: "draft",
      access_code: "ABCD2345",
      patient_language: language,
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
    vi.spyOn(api, "submitIntake").mockResolvedValue({
      id: "consultation-1",
      status: "submitted",
      access_code: "ABCD2345",
    } as never);

    renderWizard();
    fireEvent.click(screen.getByRole("button", { name: labels.language.continue }));
    await waitFor(() => expect(api.startGuestSession).toHaveBeenCalledWith(language));
    expect(await screen.findByRole("heading", { name: labels.wizard.consentTitle })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: labels.wizard.consentAgree }));
    fireEvent.click(screen.getByRole("button", { name: labels.common.continue }));
    expect(await screen.findByRole("heading", { name: labels.wizard.intakeModeTitle })).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: new RegExp(labels.wizard.modeType) })[0]);
    fireEvent.change(screen.getByLabelText(labels.wizard.typeWords), { target: { value: "माझे डोके दुखते" } });
    fireEvent.click(screen.getByRole("button", { name: labels.wizard.continueDetails }));
    expect(await screen.findByRole("heading", { name: labels.wizard.detailsTitle })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: labels.wizard.review }));
    expect(await screen.findByRole("heading", { name: labels.wizard.reviewTitle })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox", { name: labels.wizard.confirmFacts }));
    fireEvent.click(screen.getByRole("checkbox", { name: labels.wizard.sendWithoutListening }));
    fireEvent.click(screen.getByRole("button", { name: labels.wizard.send }));
    expect(await screen.findByText("ABCD-2345")).toBeInTheDocument();
    expect(document.documentElement.lang).toBe(language);
  });
});