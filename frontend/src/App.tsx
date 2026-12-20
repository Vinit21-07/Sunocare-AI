import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";
import { Navbar } from "./components/layout";
import { ToastProvider } from "./components/ui";
import { AuthProvider } from "./features/auth/AuthContext";
import { DesignSystemPage } from "./pages/DesignSystemPage";
import { DoctorDashboardPage } from "./pages/DoctorDashboardPage";
import { LandingPage } from "./pages/LandingPage";
import { LoginPage } from "./pages/LoginPage";
import { MicrophoneTestPage } from "./pages/MicrophoneTestPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { PatientDashboardPage } from "./pages/PatientDashboardPage";
import { PatientProfilePage } from "./pages/PatientProfilePage";
import { RegisterPage } from "./pages/RegisterPage";
import { SystemStatusPage } from "./pages/SystemStatusPage";

const queryClient = new QueryClient();

const utilityNavLinks = [
  { label: "Home", to: "/" },
  { label: "System Status", to: "/status" },
  { label: "Design System", to: "/design-system" },
];

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route
                path="/patient"
                element={
                  <ProtectedRoute requiredRole="patient">
                    <PatientDashboardPage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/patient/profile"
                element={
                  <ProtectedRoute requiredRole="patient">
                    <PatientProfilePage />
                  </ProtectedRoute>
                }
              />

              <Route
                path="/patient/microphone-test"
                element={
                  <ProtectedRoute requiredRole="patient">
                    <MicrophoneTestPage />
                  </ProtectedRoute>
                }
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
              <Route
                path="*"
                element={
                  <div className="min-h-screen bg-surface-page text-ink-900">
                    <Navbar links={utilityNavLinks} />
                    <NotFoundPage />
                  </div>
                }
              />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
