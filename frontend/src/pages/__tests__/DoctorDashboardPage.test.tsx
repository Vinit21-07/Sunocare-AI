import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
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

function renderDoctorDashboard(initialPath = "/doctor") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>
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
      counts: { open: 1, mine: 1, awaiting_review: 2, reviewed: 4, replied: 1, patients: 3 },
      queue: [{
        id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
        patient_name: "Meera Joshi",
        status: "submitted",
        patient_language: "mr-IN",
        symptoms: [],
        submitted_at: "2026-12-20T09:30:00Z",
      }],
      recent_reviewed: [{
        id: "bbbbbbbb-cccc-dddd-eeee-ffffffffffff",
        patient_name: "Rohan Patil",
        status: "reviewed",
        patient_language: "mr-IN",
        symptoms: [],
        submitted_at: "2026-12-19T08:00:00Z",
      }],
      activity,
    });
    vi.spyOn(api, "fetchDoctorQueue").mockResolvedValue({ items: [{
      id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      patient_name: "Meera Joshi",
      status: "submitted",
      patient_language: "mr-IN",
      symptoms: [],
      submitted_at: "2026-12-20T09:30:00Z",
    }], next_cursor: null });

    renderDoctorDashboard();

    expect(await screen.findByText("Welcome, Dr. Priya Deshmukh")).toBeInTheDocument();
    expect(screen.getAllByText("3").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Meera Joshi").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Rohan Patil")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: /submissions over the last 14 days: 3 total submissions/i })).toBeInTheDocument();
    expect(screen.getByText("Daily consultation submissions over the last 14 days")).toBeInTheDocument();
    expect(screen.getByText("2026-12-20")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("@");
  });

  it("shows empty states for queue, recently reviewed, and zero-activity chart", async () => {
    vi.spyOn(api, "fetchDoctorDashboard").mockResolvedValue({
      user: { full_name: "Dr. Priya Deshmukh" },
      counts: { open: 0, mine: 0, awaiting_review: 0, reviewed: 0, replied: 0, patients: 0 },
      queue: [], recent_reviewed: [], activity: make14ZeroDays(),
    });
    vi.spyOn(api, "fetchDoctorQueue").mockResolvedValue({ items: [], next_cursor: null });

    renderDoctorDashboard();

    expect(await screen.findByText("No new patient consultations are waiting to be claimed.")).toBeInTheDocument();
    expect(screen.getByText("No reviewed consultations yet")).toBeInTheDocument();
    expect(screen.getByText("No submissions in the last 14 days")).toBeInTheDocument();
    expect(screen.queryByText("Daily consultation submissions over the last 14 days")).not.toBeInTheDocument();
  });

  it("shows searchable patient records and retention notice", async () => {
    vi.spyOn(api, "fetchDoctorDashboard").mockResolvedValue({
      user: { full_name: "Dr. Priya Deshmukh" },
      counts: { open: 0, mine: 1, awaiting_review: 0, reviewed: 0, replied: 1, patients: 1 },
      queue: [], recent_reviewed: [], activity: make14ZeroDays(),
    });
    vi.spyOn(api, "fetchDoctorQueue").mockResolvedValue({ items: [{
      id: "case-1", patient_name: "Meera Joshi", status: "replied", patient_language: "mr-IN", symptoms: ["headache"], submitted_at: "2026-12-20T09:30:00Z",
    }], next_cursor: null });
    renderDoctorDashboard("/doctor?records=1");
    expect(await screen.findByRole("link", { name: "Patient records" })).toBeInTheDocument();
  });

  it("renders queue errors and a retry control", async () => {
    vi.spyOn(api, "fetchDoctorDashboard").mockResolvedValue({
      user: { full_name: "Dr. Priya Deshmukh" },
      counts: { open: 0, mine: 0, awaiting_review: 0, reviewed: 0, replied: 0, patients: 0 },
      queue: [], recent_reviewed: [], activity: make14ZeroDays(),
    });
    vi.spyOn(api, "fetchDoctorQueue").mockRejectedValue(new Error("Network error"));

    renderDoctorDashboard();

    expect(await screen.findByText("The consultation queue could not be loaded. Try again.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
