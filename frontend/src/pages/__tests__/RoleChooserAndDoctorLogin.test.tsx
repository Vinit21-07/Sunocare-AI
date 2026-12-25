import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthSessionRedirect } from "../../components/auth/AuthSessionRedirect";
import { ProtectedRoute } from "../../components/auth/ProtectedRoute";
import { AppShell } from "../../components/layout/AppShell";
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
      <MemoryRouter initialEntries={[initialPath]}>
        <AuthProvider>
          <AuthSessionRedirect />
          {ui}
        </AuthProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function CurrentPath() {
  const location = useLocation();
  return <div data-testid="current-path">{`${location.pathname}${location.search}`}</div>;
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
  it("shows role chooser, starts at language choice, and redirects saved patients on later visits", async () => {
    const startGuestSpy = vi.spyOn(api, "startGuestSession").mockResolvedValue({
      access_code: "ABCD2345",
      expires_at: "2026-12-27T10:00:00Z",
    });
    const { unmount } = renderApp(
      "/",
      <Routes>
        <Route path="/" element={<RoleChooserPage />} />
        <Route path="/start" element={<div>Patient Language Choice Target</div>} />
      </Routes>
    );

    expect(screen.getByRole("heading", { name: /welcome to sunocare/i })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /i am a patient/i })).not.toBeDisabled();
    });
    expect(screen.getByRole("button", { name: /i am a doctor/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /i am a patient/i }));
    expect(await screen.findByText("Patient Language Choice Target")).toBeInTheDocument();
    expect(startGuestSpy).not.toHaveBeenCalled();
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

  it("routes public patient actions to the guest dashboard", async () => {
    renderApp(
      "/home",
      <Routes>
        <Route
          path="/home"
          element={
            <PublicLayout>
              <h1>Public Home</h1>
            </PublicLayout>
          }
        />
        <Route path="/start" element={<div>Patient Language Choice Target</div>} />
      </Routes>
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "I am a patient" })).not.toBeDisabled();
    });
    fireEvent.click(screen.getByRole("button", { name: "I am a patient" }));
    expect(await screen.findByText("Patient Language Choice Target")).toBeInTheDocument();
    expect(window.localStorage.getItem(ROLE_STORAGE_KEY)).toBe("patient");
  });

  it("signs a doctor out after confirmation from the public patient action", async () => {
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue({
      id: "doctor-1",
      full_name: "Dr. Example",
      email: "doctor@example.com",
      role: "doctor",
    });
    const logoutSpy = vi.spyOn(api, "logoutAccount").mockResolvedValue(undefined);

    renderApp(
      "/home",
      <Routes>
        <Route
          path="/home"
          element={
            <PublicLayout>
              <h1>Public Home</h1>
            </PublicLayout>
          }
        />
        <Route path="/start" element={<div>Patient Language Choice Target</div>} />
      </Routes>
    );

    fireEvent.click(await screen.findByRole("button", { name: "I am a patient" }));
    expect(screen.getByText("You will be signed out as doctor on this browser.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign out and continue" }));
    expect(await screen.findByText("Patient Language Choice Target")).toBeInTheDocument();
    expect(logoutSpy).toHaveBeenCalledOnce();
    expect(window.localStorage.getItem(ROLE_STORAGE_KEY)).toBe("patient");
  });

  it("automatically starts a new guest session when a saved patient session expires", async () => {
    window.localStorage.setItem(ROLE_STORAGE_KEY, "patient");
    vi.spyOn(api, "fetchCurrentUser")
      .mockResolvedValueOnce(null)
      .mockResolvedValue({
        id: "guest-1",
        full_name: "Guest patient",
        email: null,
        role: "patient",
        is_guest: true,
      });
    const startGuestSpy = vi.spyOn(api, "startGuestSession").mockResolvedValue({
      access_code: "ABCD2345",
      expires_at: "2026-12-27T10:00:00Z",
    });

    renderApp(
      "/patient",
      <Routes>
        <Route
          path="/patient"
          element={
            <ProtectedRoute requiredRole="patient">
              <div>Guest Dashboard Ready</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    );

    expect(await screen.findByText("Guest Dashboard Ready")).toBeInTheDocument();
    expect(startGuestSpy).toHaveBeenCalledOnce();
  });

  it("requires confirmation and signs out a doctor before starting a patient session", async () => {
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue({
      id: "doctor-1",
      full_name: "Dr. Example",
      email: "doctor@example.com",
      role: "doctor",
    });
    const logoutSpy = vi.spyOn(api, "logoutAccount").mockResolvedValue(undefined);
    const startGuestSpy = vi.spyOn(api, "startGuestSession").mockResolvedValue({
      access_code: "ABCD2345",
      expires_at: "2026-12-27T10:00:00Z",
    });

    renderApp(
      "/",
      <Routes>
        <Route path="/" element={<RoleChooserPage />} />
        <Route path="/start" element={<div>Patient Language Choice Target</div>} />
      </Routes>
    );

    fireEvent.click(await screen.findByRole("button", { name: /i am a patient/i }));
    expect(screen.getByText("You will be signed out as doctor on this browser.")).toBeInTheDocument();
    expect(logoutSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /sign out & continue as patient/i }));
    expect(await screen.findByText("Patient Language Choice Target")).toBeInTheDocument();
    expect(logoutSpy).toHaveBeenCalledOnce();
    expect(startGuestSpy).not.toHaveBeenCalled();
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

  it("redirects an expired doctor session to login with the current path", async () => {
    window.localStorage.setItem(ROLE_STORAGE_KEY, "doctor");
    renderApp(
      "/doctor/consultations/case-1?tab=reply",
      <Routes>
        <Route path="/doctor/consultations/:id" element={<CurrentPath />} />
        <Route path="/doctor/login" element={<CurrentPath />} />
      </Routes>
    );

    window.dispatchEvent(new Event(api.AUTH_UNAUTHORIZED_EVENT));

    await waitFor(() => {
      expect(screen.getByTestId("current-path")).toHaveTextContent(
        "/doctor/login?next=%2Fdoctor%2Fconsultations%2Fcase-1%3Ftab%3Dreply"
      );
    });
  });

  it("keeps public patient routes out of the doctor login redirect", async () => {
    window.localStorage.setItem(ROLE_STORAGE_KEY, "doctor");
    renderApp(
      "/start",
      <Routes>
        <Route path="/start" element={<CurrentPath />} />
        <Route path="/doctor/login" element={<div>Doctor login target</div>} />
      </Routes>
    );

    window.dispatchEvent(new Event(api.AUTH_UNAUTHORIZED_EVENT));

    await waitFor(() => expect(screen.getByTestId("current-path")).toHaveTextContent("/start"));
    expect(screen.queryByText("Doctor login target")).not.toBeInTheDocument();
  });

  it("shows doctor account actions and changes the password without ending this session", async () => {
    window.localStorage.setItem(ROLE_STORAGE_KEY, "doctor");
    const signOut = vi.fn();
    const signOutEverywhere = vi.fn();
    const changePasswordSpy = vi.spyOn(api, "changeDoctorPassword").mockResolvedValue({
      detail: "Password updated. Other sessions have been signed out.",
    });

    renderApp(
      "/doctor",
      <AppShell
        pageTitle="Doctor Dashboard"
        navItems={[]}
        userName="Dr. Example"
        userRole="doctor"
        onSignOut={signOut}
        onSignOutEverywhere={signOutEverywhere}
      >
        <h1>Doctor dashboard content</h1>
      </AppShell>
    );

    fireEvent.click(screen.getByRole("button", { name: "Account menu for Dr. Example" }));
    expect(screen.getByRole("menuitem", { name: "Dashboard" })).toHaveAttribute("href", "/doctor");
    expect(screen.getByRole("menuitem", { name: "Sign out everywhere" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("menuitem", { name: "Switch role" }));
    expect(window.localStorage.getItem(ROLE_STORAGE_KEY)).toBeNull();
    expect(signOut).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Account menu for Dr. Example" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Change password" }));
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "StrongPass123" } });
    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "NewStrongPass456" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "NewStrongPass456" } });
    fireEvent.click(screen.getByRole("button", { name: "Update password" }));

    expect(await screen.findByText(/other active sessions have been signed out/i)).toBeInTheDocument();
    expect(changePasswordSpy).toHaveBeenCalledWith({
      current_password: "StrongPass123",
      new_password: "NewStrongPass456",
    });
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
