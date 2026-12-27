import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components/ui";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { PatientProfilePage } from "../PatientProfilePage";

const mockPatient: api.AuthUser = {
  id: "11111111-1111-1111-1111-111111111111",
  full_name: "Aarav Kulkarni",
  email: "aarav@example.com",
  role: "patient",
};

const mockLanguages: api.LanguageItem[] = [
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
    code: "hi-IN",
    english_name: "Hindi",
    native_name: "हिन्दी",
    script: "Devanagari",
    status: "in_development",
    selectable: true,
    cap_stt: true,
    cap_translate: true,
    cap_tts: true,
  },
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
];

function renderProfilePage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={["/patient/profile"]}>
            <PatientProfilePage />
          </MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(mockPatient);
  vi.spyOn(api, "fetchLanguages").mockResolvedValue(mockLanguages);
  vi.spyOn(api, "fetchPatientProfile").mockResolvedValue({
    full_name: "Aarav Kulkarni",
    email: "aarav@example.com",
    preferred_language: null,
    date_of_birth: null,
    profile_complete: false,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("PatientProfilePage", () => {
  it("offers language selection through the searchable dropdown", async () => {
    vi.spyOn(api, "fetchPatientProfile").mockResolvedValue({
      full_name: "Aarav Kulkarni",
      email: "aarav@example.com",
      preferred_language: "en-IN",
      date_of_birth: null,
      profile_complete: false,
    });
    renderProfilePage();

    await screen.findByText("Preferred language");
    const dropdown = screen.getAllByRole("button").find((button) => button.getAttribute("aria-haspopup") === "listbox");
    expect(dropdown).toBeDefined();
    fireEvent.click(dropdown!);
    const searchInput = screen.getByRole("combobox", { name: /search by language name/i });
    fireEvent.change(searchInput, { target: { value: "Marathi" } });
    const marathiOption = screen.getByRole("option", { name: /marathi/i });
    expect(marathiOption).toHaveAttribute("dir", "ltr");
    fireEvent.click(marathiOption);

    expect(dropdown).toHaveTextContent("Marathi");
    expect(dropdown).toHaveTextContent("मराठी");
  });

  it("search finds a language by native and English name", async () => {
    renderProfilePage();

    await screen.findByText("Preferred language");
    const dropdown = screen.getAllByRole("button").find((button) => button.getAttribute("aria-haspopup") === "listbox");
    expect(dropdown).toBeDefined();
    fireEvent.click(dropdown!);
    const searchInput = screen.getByRole("combobox", { name: /search by language name/i });
    fireEvent.change(searchInput, { target: { value: "मराठी" } });

    expect(screen.getByRole("option", { name: /marathi/i })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /tamil/i })).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: "Tamil" } });
    expect(screen.getByRole("option", { name: /tamil/i })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /marathi/i })).not.toBeInTheDocument();
  });

  it("displays server error when saving fails", async () => {
    vi.spyOn(api, "updatePatientProfile").mockRejectedValue(
      new api.ApiError(422, "Please check the highlighted fields.", [
        { field: "full_name", message: "Full name is too short." },
      ])
    );

    renderProfilePage();

    await screen.findByText("Preferred language");
    const dropdown = screen.getAllByRole("button").find((button) => button.getAttribute("aria-haspopup") === "listbox");
    expect(dropdown).toBeDefined();
    fireEvent.click(dropdown!);
    fireEvent.click(screen.getByRole("option", { name: /marathi/i }));
    fireEvent.submit(document.querySelector("form")!);

    await waitFor(() => {
      expect(screen.getByText("Full name is too short.")).toBeInTheDocument();
    });
  });
});
