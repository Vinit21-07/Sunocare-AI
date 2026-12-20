import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { LayoutDashboard } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../../components/layout/AppShell";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { PatientDashboardPage } from "../PatientDashboardPage";

const mockPatientUser: api.AuthUser = {
  id: "11111111-1111-1111-1111-111111111111",
  full_name: "Aarav Kulkarni",
  email: "aarav@example.com",
  role: "patient",
};

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/patient"]}>
          <PatientDashboardPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(mockPatientUser);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("PatientDashboardPage", () => {
  it("shows skeletons while loading", () => {
    vi.spyOn(api, "fetchPatientDashboard").mockReturnValue(new Promise(() => {}));
    renderDashboard();

    expect(screen.getByLabelText("Loading dashboard")).toBeInTheDocument();
  });

  it("renders the three counts from the API response", async () => {
    vi.spyOn(api, "fetchPatientDashboard").mockResolvedValue({
      user: { full_name: "Aarav Kulkarni" },
      profile_complete: true,
      preferred_language: "mr-IN",
      counts: { total: 5, draft: 1, submitted: 2, reviewed: 2 },
      recent_consultations: [
        {
          id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          status: "submitted",
          created_at: "2026-12-20T10:00:00Z",
        },
      ],
    });

    renderDashboard();

    expect(await screen.findByText("Total consultations")).toBeInTheDocument();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByText("Awaiting doctor review")).toBeInTheDocument();
    expect(screen.getByText("Reviewed by doctor")).toBeInTheDocument();
    expect(screen.getAllByText("2")).toHaveLength(2);
    expect(screen.getByText(/#aaaaaaaa/i)).toBeInTheDocument();
  });

  it("shows the empty state and profile alert when profile is incomplete", async () => {
    vi.spyOn(api, "fetchPatientDashboard").mockResolvedValue({
      user: { full_name: "Aarav Kulkarni" },
      profile_complete: false,
      preferred_language: null,
      counts: { total: 0, draft: 0, submitted: 0, reviewed: 0 },
      recent_consultations: [],
    });

    renderDashboard();

    expect(
      await screen.findByText(/voice consultations are not available in this prototype build yet/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/complete your profile: choose your preferred language/i)
    ).toBeInTheDocument();
  });

  it("hides the profile alert when profile_complete is true", async () => {
    vi.spyOn(api, "fetchPatientDashboard").mockResolvedValue({
      user: { full_name: "Aarav Kulkarni" },
      profile_complete: true,
      preferred_language: "mr-IN",
      counts: { total: 0, draft: 0, submitted: 0, reviewed: 0 },
      recent_consultations: [],
    });

    renderDashboard();

    expect(
      await screen.findByRole("heading", { name: "No consultations yet" })
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/complete your profile: choose your preferred language/i)
    ).not.toBeInTheDocument();
  });

  it("shows the error state and retries on button click", async () => {
    const fetchSpy = vi
      .spyOn(api, "fetchPatientDashboard")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        user: { full_name: "Aarav Kulkarni" },
        profile_complete: true,
        preferred_language: "mr-IN",
        counts: { total: 0, draft: 0, submitted: 0, reviewed: 0 },
        recent_consultations: [],
      });

    renderDashboard();

    expect(await screen.findByText(/could not load dashboard/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByRole("heading", { name: "No consultations yet" })
    ).toBeInTheDocument();
  });
});

describe("AppShell", () => {
  it("opens and closes mobile menu and marks current page with aria-current", () => {
    render(
      <MemoryRouter initialEntries={["/patient"]}>
        <AppShell
          pageTitle="Patient Dashboard"
          navItems={[
            { label: "Dashboard", to: "/patient", icon: LayoutDashboard },
          ]}
          userName="Aarav Kulkarni"
          userRole="patient"
          onSignOut={vi.fn()}
        >
          <div>Dashboard body</div>
        </AppShell>
      </MemoryRouter>
    );

    const activeLink = screen.getByRole("link", { name: /dashboard/i });
    expect(activeLink).toHaveAttribute("aria-current", "page");

    const openBtn = screen.getByRole("button", { name: /open navigation menu/i });
    fireEvent.click(openBtn);
    expect(screen.getByRole("dialog", { name: /navigation menu/i })).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: /close navigation menu/i });
    fireEvent.click(closeBtn);
    expect(screen.queryByRole("dialog", { name: /navigation menu/i })).not.toBeInTheDocument();
  });
});
