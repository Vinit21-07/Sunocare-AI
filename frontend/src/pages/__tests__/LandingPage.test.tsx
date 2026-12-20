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
    expect(headings[0]).toHaveTextContent(/language barrier/i);
  });

  it("has navigation anchor links pointing to existing section ids", () => {
    const { container } = renderLandingPage();

    const nav = screen.getByRole("navigation", { name: /main navigation/i });
    const anchorLinks = Array.from(nav.querySelectorAll('a[href^="#"]'));
    expect(anchorLinks.length).toBeGreaterThan(0);

    for (const link of anchorLinks) {
      const href = link.getAttribute("href");
      expect(href).toBeTruthy();
      const targetId = href!.slice(1);
      expect(container.querySelector(`#${targetId}`)).not.toBeNull();
    }
  });

  it("displays Planned labels for unbuilt capabilities", () => {
    renderLandingPage();

    const plannedLabels = screen.getAllByText(/^Planned$/);
    expect(plannedLabels.length).toBeGreaterThanOrEqual(3);
  });

  it("captions the hero illustration with Not real patient data", () => {
    renderLandingPage();

    expect(screen.getByText(/Not real patient data/i)).toBeInTheDocument();
  });
});
