import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { LandingPage } from "../LandingPage";

function renderLandingPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter>
          <LandingPage />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
  vi.spyOn(api, "fetchLanguages").mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("LandingPage", () => {
  it("renders exactly one h1 heading", () => {
    renderLandingPage();

    const headings = screen.getAllByRole("heading", { level: 1 });
    expect(headings).toHaveLength(1);
    expect(headings[0]).toHaveTextContent(/own language/i);
  });

  it("captions the interface preview with Not real patient data", () => {
    renderLandingPage();

    expect(screen.getAllByText(/Not real patient data/i).length).toBeGreaterThanOrEqual(1);
  });
});
