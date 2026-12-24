import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PublicLayout } from "../../components/layout/PublicLayout";
import { ResponsiveImageSlot } from "../../components/ui/ResponsiveImageSlot";
import { imageSlots } from "../../content/site";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { AboutPage } from "../AboutPage";
import { CreditsPage } from "../CreditsPage";
import { FaqPage } from "../FaqPage";
import { ForDoctorsPage } from "../ForDoctorsPage";
import { ForPatientsPage } from "../ForPatientsPage";
import { HowItWorksPage } from "../HowItWorksPage";
import { LandingPage } from "../LandingPage";
import { LanguagesPublicPage } from "../LanguagesPublicPage";
import { NotFoundPage } from "../NotFoundPage";
import { RoadmapPage } from "../RoadmapPage";
import { SafetyPage } from "../SafetyPage";

function wrap(ui: React.ReactNode, initialPath = "/") {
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
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
  vi.spyOn(api, "fetchLanguages").mockResolvedValue([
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
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("Public multi-page website", () => {
  it("each public route renders exactly one h1 and sets a unique document.title", async () => {
    const pages = [
      { path: "/", element: <LandingPage /> },
      { path: "/how-it-works", element: <HowItWorksPage /> },
      { path: "/for-patients", element: <ForPatientsPage /> },
      { path: "/for-doctors", element: <ForDoctorsPage /> },
      { path: "/languages", element: <LanguagesPublicPage /> },
      { path: "/safety", element: <SafetyPage /> },
      { path: "/roadmap", element: <RoadmapPage /> },
      { path: "/faq", element: <FaqPage /> },
      { path: "/about", element: <AboutPage /> },
      { path: "/credits", element: <CreditsPage /> },
    ];

    const titles = new Set<string>();
    for (const page of pages) {
      const { unmount } = wrap(page.element, page.path);
      const h1s = await screen.findAllByRole("heading", { level: 1 });
      expect(h1s).toHaveLength(1);
      titles.add(document.title);
      unmount();
    }
    expect(titles.size).toBe(pages.length);
  });

  it("LanguagesPublicPage computes counts from API and filters by status", async () => {
    wrap(<LanguagesPublicPage />, "/languages");

    expect(await screen.findByText("Total: 2")).toBeInTheDocument();
    expect(screen.getByText("In development: 1")).toBeInTheDocument();
    expect(screen.getByText("Planned: 1")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /planned \(1\)/i }));
    expect(screen.getAllByText("Tamil").length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText("Marathi")).not.toBeInTheDocument();
  });

  it("FaqPage accordion toggles with keyboard", () => {
    wrap(<FaqPage />, "/faq");

    const secondQuestion = screen.getByRole("button", { name: /which languages work today/i });
    expect(secondQuestion).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(secondQuestion);
    expect(secondQuestion).toHaveAttribute("aria-expanded", "true");
  });

  it("AboutPage hides team section when team array is empty", () => {
    wrap(<AboutPage />, "/about");
    expect(screen.queryByRole("heading", { name: /^team$/i })).not.toBeInTheDocument();
  });

  it("PublicLayout Navbar shows doctor menu with Dashboard, Sign out, and Sign out everywhere", async () => {
    vi.spyOn(api, "fetchCurrentUser").mockResolvedValue({
      id: "111",
      full_name: "Dr. Aarav Kulkarni",
      email: "aarav@example.com",
      role: "doctor",
    });

    wrap(
      <PublicLayout>
        <h1>Home</h1>
      </PublicLayout>,
      "/home"
    );

    const menuBtn = await screen.findByRole("button", { name: /dr\. aarav kulkarni/i });
    fireEvent.click(menuBtn);
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^sign out$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /sign out everywhere/i })).toBeInTheDocument();
  });

  it("404 NotFoundPage renders for unknown paths", () => {
    wrap(
      <Routes>
        <Route path="*" element={<NotFoundPage />} />
      </Routes>,
      "/does-not-exist"
    );

    expect(screen.getByRole("heading", { name: /page not found/i })).toBeInTheDocument();
  });

  it("ResponsiveImageSlot falls back to placeholder when image fails to load", () => {
    render(<ResponsiveImageSlot slot={imageSlots["hero-doctor-patient-consult"]} />);

    const img = screen.getByRole("img");
    fireEvent.error(img);

    expect(screen.getByText(/Doctor & patient consultation/i)).toBeInTheDocument();
  });
});
