import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Outlet, Route, Routes } from "react-router-dom";
import { Analytics } from "@vercel/analytics/react";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { AuthSessionRedirect } from "./components/auth/AuthSessionRedirect";
import { Navbar, PageContainer } from "./components/layout";
import { Skeleton, ToastProvider } from "./components/ui";
import { AuthProvider } from "./features/auth/AuthContext";
import { DesignSystemPage } from "./pages/DesignSystemPage";
import { DoctorConsultationDetailPage } from "./pages/DoctorConsultationDetailPage";
import { DoctorDashboardPage } from "./pages/DoctorDashboardPage";
import { DoctorLoginPage } from "./pages/DoctorLoginPage";
import { PatientDashboardPage } from "./pages/PatientDashboardPage";
import { RoleChooserPage } from "./pages/RoleChooserPage";
import { SystemStatusPage } from "./pages/SystemStatusPage";
import { TranslationCheckPage } from "./pages/TranslationCheckPage";
import { VoiceCheckPage } from "./pages/VoiceCheckPage";

const SimpleStartWizardPage = lazy(() =>
  import("./pages/SimpleStartWizardPage").then((m) => ({ default: m.SimpleStartWizardPage }))
);
const TrackReplyPage = lazy(() =>
  import("./pages/TrackReplyPage").then((m) => ({ default: m.TrackReplyPage }))
);

const LandingPage = lazy(() =>
  import("./pages/LandingPage").then((m) => ({ default: m.LandingPage }))
);
const HowItWorksPage = lazy(() =>
  import("./pages/HowItWorksPage").then((m) => ({ default: m.HowItWorksPage }))
);
const ForPatientsPage = lazy(() =>
  import("./pages/ForPatientsPage").then((m) => ({ default: m.ForPatientsPage }))
);
const ForDoctorsPage = lazy(() =>
  import("./pages/ForDoctorsPage").then((m) => ({ default: m.ForDoctorsPage }))
);
const LanguagesPublicPage = lazy(() =>
  import("./pages/LanguagesPublicPage").then((m) => ({ default: m.LanguagesPublicPage }))
);
const SafetyPage = lazy(() =>
  import("./pages/SafetyPage").then((m) => ({ default: m.SafetyPage }))
);
const RoadmapPage = lazy(() =>
  import("./pages/RoadmapPage").then((m) => ({ default: m.RoadmapPage }))
);
const FaqPage = lazy(() =>
  import("./pages/FaqPage").then((m) => ({ default: m.FaqPage }))
);
const AboutPage = lazy(() =>
  import("./pages/AboutPage").then((m) => ({ default: m.AboutPage }))
);
const CreditsPage = lazy(() =>
  import("./pages/CreditsPage").then((m) => ({ default: m.CreditsPage }))
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);

const queryClient = new QueryClient();

const utilityNavLinks = [
  { label: "Home", to: "/" },
  { label: "System Status", to: "/status" },
  { label: "Design System", to: "/design-system" },
];

function PublicSuspenseFallback() {
  return (
    <PageContainer className="py-12 space-y-6" aria-label="Loading page">
      <Skeleton variant="rectangular" className="h-12 w-2/3 rounded-xl" />
      <Skeleton variant="rectangular" className="h-64 rounded-2xl" />
    </PageContainer>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ToastProvider>
            <AuthSessionRedirect />
            <Analytics />
            <Suspense fallback={<PublicSuspenseFallback />}>
              <Routes>
                <Route path="/" element={<RoleChooserPage />} />
                <Route path="/home" element={<LandingPage />} />
                <Route path="/how-it-works" element={<HowItWorksPage />} />
                <Route path="/for-patients" element={<ForPatientsPage />} />
                <Route path="/for-doctors" element={<ForDoctorsPage />} />
                <Route path="/languages" element={<LanguagesPublicPage />} />
                <Route path="/safety" element={<SafetyPage />} />
                <Route path="/roadmap" element={<RoadmapPage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/credits" element={<CreditsPage />} />

                <Route path="/start" element={<SimpleStartWizardPage />} />
                <Route path="/track" element={<TrackReplyPage />} />
                <Route path="/doctor/login" element={<DoctorLoginPage />} />
                <Route path="/login" element={<Navigate to="/doctor/login" replace />} />
                <Route path="/register" element={<DoctorLoginPage initialTab="register" />} />

                <Route
                  path="/patient"
                  element={
                    <ProtectedRoute requiredRole="patient">
                      <Outlet />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<PatientDashboardPage />} />
                  <Route path="profile" element={<Navigate to="/patient" replace />} />
                  <Route path="voice-check" element={<VoiceCheckPage />} />
                  <Route path="translation-check" element={<TranslationCheckPage />} />
                  <Route path="microphone-test" element={<Navigate to="/patient/voice-check" replace />} />
                  <Route path="*" element={<Navigate to="/patient" replace />} />
                </Route>
                <Route
                  path="/doctor"
                  element={
                    <ProtectedRoute requiredRole="doctor">
                      <Outlet />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<DoctorDashboardPage />} />
                  <Route path="consultations/:id" element={<DoctorConsultationDetailPage />} />
                  <Route path="*" element={<Navigate to="/doctor" replace />} />
                </Route>

                <Route
                  path="/status"
                  element={
                    <div className="min-h-screen bg-surface-page text-ink-900">
                      <Navbar links={utilityNavLinks} />
                      <SystemStatusPage />
                    </div>
                  }
                />
                <Route
                  path="/design-system"
                  element={
                    <div className="min-h-screen bg-surface-page text-ink-900">
                      <Navbar links={utilityNavLinks} />
                      <DesignSystemPage />
                    </div>
                  }
                />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
