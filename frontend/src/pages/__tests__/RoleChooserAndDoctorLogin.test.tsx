import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicLayout } from "../../components/layout/PublicLayout";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { ROLE_STORAGE_KEY } from "../../lib/roleStorage";
import { DoctorLoginPage } from "../DoctorLoginPage";
import { RoleChooserPage } from "../RoleChooserPage";

function renderApp(initialPath: string, ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  window.localStorage.clear();
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("RoleChooserPage & DoctorLoginPage", () => {
  it("shows role chooser on first visit and redirects on later visits when sunocare_role is saved", async () => {
    const { unmount } = renderApp(
      "/",
      <Routes>
        <Route path="/" element={<RoleChooserPage />} />
        <Route path="/patient" element={<div>Patient Dashboard Target</div>} />
      </Routes>
    );

    expect(screen.getByRole("heading", { name: /welcome to sunocare/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /i am a patient/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /i am a doctor/i })).toBeInTheDocument();
    unmount();

    // Subsequent visit with saved patient role redirects immediately without showing chooser
    window.localStorage.setItem(ROLE_STORAGE_KEY, "patient");
    renderApp(
      "/",
      <Routes>
        <Route path="/" element={<RoleChooserPage />} />
        <Route path="/patient" element={<div>Patient Dashboard Target</div>} />
      </Routes>
    );

    await waitFor(() => {
      expect(screen.getByText("Patient Dashboard Target")).toBeInTheDocument();
    });
    expect(screen.queryByRole("heading", { name: /welcome to sunocare/i })).not.toBeInTheDocument();
  });

  it("Switch role clears sunocare_role and returns to /", async () => {
    window.localStorage.setItem(ROLE_STORAGE_KEY, "patient");
    renderApp(
      "/home",
      <Routes>
        <Route path="/" element={<div>Role Chooser Target</div>} />
        <Route
          path="/home"
          element={
            <PublicLayout>
              <h1>Public Home</h1>
            </PublicLayout>
          }
        />
      </Routes>
    );

    fireEvent.click(screen.getByRole("button", { name: /switch role/i }));

    await waitFor(() => {
      expect(screen.getByText("Role Chooser Target")).toBeInTheDocument();
    });
    expect(window.localStorage.getItem(ROLE_STORAGE_KEY)).toBeNull();
  });

  it("DoctorLoginPage renders split-screen layout, remember checkbox checked by default, and register tab", () => {
    renderApp(
      "/doctor/login",
      <Routes>
        <Route path="/doctor/login" element={<DoctorLoginPage />} />
      </Routes>
    );

    expect(screen.getByText(/every patient/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /doctor portal/i })).toBeInTheDocument();

    const rememberCheckbox = screen.getByRole("checkbox", {
      name: /keep me signed in on this device/i,
    });
    expect(rememberCheckbox).toBeChecked();
    expect(screen.getByText(/untick this on a shared computer/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /create doctor account/i }));
    expect(screen.getByText(/prototype: accounts are not verified/i)).toBeInTheDocument();
  });
});
