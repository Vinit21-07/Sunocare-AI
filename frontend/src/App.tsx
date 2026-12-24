import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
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

const StartWizardPage = lazy(() =>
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
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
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

                <Route path="/start" element={<StartWizardPage />} />
                <Route path="/track" element={<TrackReplyPage />} />
                <Route path="/doctor/login" element={<DoctorLoginPage />} />
                <Route path="/login" element={<Navigate to="/doctor/login" replace />} />
                <Route path="/register" element={<DoctorLoginPage initialTab="register" />} />

                <Route
                  path="/patient"
                  element={
                    <ProtectedRoute requiredRole="patient">
                      <PatientDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route path="/patient/profile" element={<Navigate to="/start" replace />} />
                <Route path="/patient/voice-check" element={<VoiceCheckPage />} />
                <Route path="/patient/translation-check" element={<TranslationCheckPage />} />
                <Route
                  path="/patient/microphone-test"
                  element={<Navigate to="/patient/voice-check" replace />}
                />
                <Route
                  path="/doctor"
                  element={
                    <ProtectedRoute requiredRole="doctor">
                      <DoctorDashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/doctor/consultations/:id"
                  element={
                    <ProtectedRoute requiredRole="doctor">
                      <DoctorConsultationDetailPage />
                    </ProtectedRoute>
                  }
                />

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
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
