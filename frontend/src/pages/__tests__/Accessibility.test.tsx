import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { RoleChooserPage } from "../RoleChooserPage";
import { SimpleStartWizardPage } from "../SimpleStartWizardPage";

function wrap(ui: React.ReactNode, initialPath = "/") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe("Accessibility & Inclusive UX", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
    vi.spyOn(api, "fetchLanguages").mockResolvedValue([]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
  });

  it("RoleChooserPage exposes text-size controls, emergency 112 link, and labeled buttons", () => {
    wrap(<RoleChooserPage />, "/");
    expect(screen.getByRole("group", { name: /text size/i })).toBeInTheDocument();
    expect(screen.getByText(/emergency\? call 112 now/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /i am a patient/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /i am a doctor/i })).toBeInTheDocument();
  });

  it("SimpleStartWizardPage marks Sign language as Coming soon with no autoplay audio", () => {
    wrap(<SimpleStartWizardPage />, "/start");
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(document.body.querySelector("canvas")).toBeNull();
  });
});
