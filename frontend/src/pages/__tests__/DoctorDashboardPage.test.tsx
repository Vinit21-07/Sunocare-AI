import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { DoctorDashboardPage } from "../DoctorDashboardPage";

const mockDoctorUser: api.AuthUser = {
  id: "22222222-2222-2222-2222-222222222222",
  full_name: "Dr. Priya Deshmukh",
  email: "doc@example.com",
  role: "doctor",
};

function make14ZeroDays(): api.DoctorActivityPoint[] {
  return Array.from({ length: 14 }, (_, idx) => ({
    date: `2026-12-${String(idx + 7).padStart(2, "0")}`,
    submitted_count: 0,
  }));
}

function renderDoctorDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={["/doctor"]}>
          <DoctorDashboardPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(mockDoctorUser);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("DoctorDashboardPage", () => {
  it("shows skeletons while loading", () => {
    vi.spyOn(api, "fetchDoctorDashboard").mockReturnValue(new Promise(() => {}));
    renderDoctorDashboard();

    expect(screen.getByLabelText("Loading doctor dashboard")).toBeInTheDocument();
  });

  it("renders counts, queue rows, chart, and hidden accessible table without any email", async () => {
    const activity = make14ZeroDays();
    activity[13] = { date: "2026-12-20", submitted_count: 3 };

    vi.spyOn(api, "fetchDoctorDashboard").mockResolvedValue({
      user: { full_name: "Dr. Priya Deshmukh" },
      counts: { awaiting_review: 2, reviewed: 4, patients: 3 },
      queue: [
        {
          id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
          patient_name: "Meera Joshi",
          status: "submitted",
          submitted_at: "2026-12-20T09:30:00Z",
        },
      ],
      recent_reviewed: [
        {
          id: "bbbbbbbb-cccc-dddd-eeee-ffffffffffff",
          patient_name: "Rohan Patil",
          status: "reviewed",
          submitted_at: "2026-12-19T08:00:00Z",
        },
      ],
      activity,
    });

    renderDoctorDashboard();

    expect(await screen.findByText("Welcome, Dr. Priya Deshmukh")).toBeInTheDocument();
    expect(screen.getByText("4")).toBeInTheDocument();
    expect(screen.getAllByText("Meera Joshi").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Rohan Patil")).toBeInTheDocument();

    // Accessible chart region & hidden table present
    expect(
      screen.getByRole("region", {
        name: /submissions over the last 14 days: 3 total submissions/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText("Daily consultation submissions over the last 14 days")
    ).toBeInTheDocument();
    expect(screen.getByText("2026-12-20")).toBeInTheDocument();

    // No email rendered anywhere on the page
    expect(document.body.textContent).not.toContain("@");
  });

  it("shows empty states for queue, recently reviewed, and zero-activity chart", async () => {
    vi.spyOn(api, "fetchDoctorDashboard").mockResolvedValue({
      user: { full_name: "Dr. Priya Deshmukh" },
      counts: { awaiting_review: 0, reviewed: 0, patients: 0 },
      queue: [],
      recent_reviewed: [],
      activity: make14ZeroDays(),
    });

    renderDoctorDashboard();

    expect(
      await screen.findByText("No consultations are waiting for your review.")
    ).toBeInTheDocument();
    expect(screen.getByText("No reviewed consultations yet")).toBeInTheDocument();
    expect(screen.getByText("No submissions in the last 14 days")).toBeInTheDocument();
    expect(
      screen.queryByText("Daily consultation submissions over the last 14 days")
    ).not.toBeInTheDocument();
  });

  it("shows error state and retries on button click", async () => {
    const fetchSpy = vi
      .spyOn(api, "fetchDoctorDashboard")
      .mockRejectedValueOnce(new Error("Network error"))
      .mockResolvedValueOnce({
        user: { full_name: "Dr. Priya Deshmukh" },
        counts: { awaiting_review: 0, reviewed: 0, patients: 0 },
        queue: [],
        recent_reviewed: [],
        activity: make14ZeroDays(),
      });

    renderDoctorDashboard();

    expect(
      await screen.findByText(/could not load doctor dashboard/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /try again/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
    expect(
      await screen.findByText("No consultations are waiting for your review.")
    ).toBeInTheDocument();
  });
});
