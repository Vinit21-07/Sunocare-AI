import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { LayoutDashboard } from "lucide-react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../../components/layout/AppShell";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { PatientDashboardPage } from "../PatientDashboardPage";

const mockGuestUser: api.AuthUser = {
  id: "11111111-1111-1111-1111-111111111111",
  full_name: "Guest Patient",
  email: null,
  role: "patient",
  is_guest: true,
  access_code: "ABCD2345",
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
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(mockGuestUser);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("PatientDashboardPage", () => {
  it("renders Describe your problem, access code, and emergency 112 strip without login", async () => {
    vi.spyOn(api, "fetchIntakeStatus").mockResolvedValue({
      id: null,
      status: null,
      access_code: "ABCD2345",
      patient_language: "mr-IN",
      submitted_at: null,
      claimed_at: null,
      doctor_reply_text: null,
      doctor_reply_translated: null,
      doctor_reply_lang: null,
      replied_at: null,
    });

    renderDashboard();

    expect(await screen.findByText("ABCD-2345")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /describe your problem/i })).toBeInTheDocument();
    expect(screen.getByText(/emergency\? call 112 now/i)).toBeInTheDocument();
    expect(screen.getByText(/no consultation sent yet/i)).toBeInTheDocument();
  });

  it("AppShell mobile menu opens and closes and marks current page with aria-current", () => {
    render(
      <MemoryRouter initialEntries={["/patient"]}>
        <AppShell
          pageTitle="Patient Home"
          navItems={[{ label: "Dashboard", to: "/patient", icon: LayoutDashboard }]}
          userName="Guest Patient"
          userRole="patient"
          onSignOut={() => {}}
        >
          <div>Content</div>
        </AppShell>
      </MemoryRouter>
    );

    const activeLinks = screen.getAllByRole("link", { name: "Dashboard" });
    expect(activeLinks[0]).toHaveAttribute("aria-current", "page");

    const openBtn = screen.getByRole("button", { name: "Open navigation menu" });
    fireEvent.click(openBtn);
    expect(screen.getByRole("dialog", { name: "Navigation menu" })).toBeInTheDocument();

    const closeBtn = screen.getByRole("button", { name: "Close navigation menu" });
    fireEvent.click(closeBtn);
    expect(screen.queryByRole("dialog", { name: "Navigation menu" })).not.toBeInTheDocument();
  });
});
