import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, PhoneCall, Stethoscope, User } from "lucide-react";
import { Button, Modal } from "../components/ui";
import { useAuth } from "../features/auth/AuthContext";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { startGuestSession } from "../lib/api";
import { getSavedRole, setSavedRole } from "../lib/roleStorage";

const GREETINGS = ["नमस्कार", "नमस्ते", "Welcome", "வணக்கம்", "নমস্কার", "నమస్కారం"];

export function RoleChooserPage() {
  useDocumentMeta({
    title: "Welcome to SunoCare AI",
    description: "Choose whether you are a patient or a doctor to continue.",
  });

  const { user, isLoading, logout, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [greetingIndex, setGreetingIndex] = useState(0);
  const [confirmDoctorSignOut, setConfirmDoctorSignOut] = useState(false);
  const [isStartingPatient, setIsStartingPatient] = useState(false);
  const [choiceError, setChoiceError] = useState<string | null>(null);
  const [textSize, setTextSize] = useState<"base" | "lg" | "xl">(() => {
    if (typeof window === "undefined") return "base";
    const saved = window.localStorage.getItem("sunocare_text_size");
    return saved === "lg" || saved === "xl" ? saved : "base";
  });

  const savedRole = getSavedRole();

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sizeMap = { base: "16px", lg: "18px", xl: "20px" };
    document.documentElement.style.fontSize = sizeMap[textSize];
    window.localStorage.setItem("sunocare_text_size", textSize);
  }, [textSize]);

  // Cycle multilingual greetings
  useEffect(() => {
    const timer = window.setInterval(() => {
      setGreetingIndex((prev) => (prev + 1) % GREETINGS.length);
    }, 2200);
    return () => window.clearInterval(timer);
  }, []);

  // Immediate redirect if role is already remembered
  useEffect(() => {
    if (!savedRole) return;
    if (savedRole === "patient") {
      navigate("/patient", { replace: true });
      return;
    }
    if (savedRole === "doctor" && !isLoading) {
      if (user?.role === "doctor") {
        navigate("/doctor", { replace: true });
      } else {
        navigate("/doctor/login", { replace: true });
      }
    }
  }, [savedRole, isLoading, user, navigate]);

  const enterPatientFlow = async () => {
    setIsStartingPatient(true);
    setChoiceError(null);
    try {
      if (!(user?.role === "patient" && user.is_guest)) {
        await startGuestSession();
        await refreshUser();
      }
      setSavedRole("patient");
      navigate("/patient", { replace: true });
    } catch {
      setChoiceError("We could not start a patient session. Please try again.");
    } finally {
      setIsStartingPatient(false);
    }
  };

  const handleChoosePatient = () => {
    if (user?.role === "doctor") {
      setConfirmDoctorSignOut(true);
      return;
    }
    void enterPatientFlow();
  };

  const handleConfirmSwitchToPatient = async () => {
    setConfirmDoctorSignOut(false);
    try {
      await logout();
      await enterPatientFlow();
    } catch {
      setChoiceError("We could not sign out the doctor session. Please try again.");
    }
  };

  const handleChooseDoctor = () => {
    setSavedRole("doctor");
    if (user?.role === "doctor") {
      navigate("/doctor", { replace: true });
    } else {
      navigate("/doctor/login", { replace: true });
    }
  };

  if (savedRole) {
    return null;
  }

  return (
    <div className="relative min-h-screen flex flex-col bg-page-mesh text-ink-900 overflow-hidden">
      {/* Soft decorative background image on desktop */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:block fixed inset-0 opacity-[0.07] bg-cover bg-center"
        style={{ backgroundImage: "url('/images/auth-hero.svg')" }}
      />

      {/* Top utility strip */}
      <div className="relative z-10 bg-ink-900 text-white text-caption">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Emergency? Call 112 now.</span>
          </div>
          <div className="flex items-center gap-1" role="group" aria-label="Text size">
            {(["base", "lg", "xl"] as const).map((sz, idx) => (
              <button
                key={sz}
                type="button"
                onClick={() => setTextSize(sz)}
                aria-pressed={textSize === sz}
                className={`rounded px-2 py-0.5 text-caption font-semibold cursor-pointer ${
                  textSize === sz ? "bg-white text-ink-900" : "text-ink-200 hover:text-white"
                }`}
              >
                {idx === 0 ? "A" : idx === 1 ? "A+" : "A++"}
              </button>
            ))}
          </div>
        </div>
      </div>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
        <div className="w-full max-w-3xl space-y-8 text-center">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/90 px-4 py-1.5 shadow-xs">
              <Stethoscope className="h-4 w-4 text-brand-600" aria-hidden="true" />
              <span className="text-small font-semibold text-brand-800">SunoCare AI</span>
            </div>

            <p
              key={greetingIndex}
              aria-live="polite"
              className="role-chooser-greeting greeting-fade text-h3 font-semibold text-brand-700"
            >
              {GREETINGS[greetingIndex]}
            </p>

            <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900 sm:text-4xl">
              Welcome to SunoCare
            </h1>
            <p className="text-body text-ink-600 max-w-xl mx-auto">
              Choose how you are using SunoCare today. We will remember your choice on this device.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <button
              type="button"
              disabled={isLoading || isStartingPatient}
              onClick={handleChoosePatient}
              className="role-chooser-card group relative flex flex-col items-start justify-between rounded-3xl border-2 border-brand-200 bg-white/95 p-7 text-left shadow-md transition-all duration-200 hover:border-brand-500 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 cursor-pointer min-h-[200px] disabled:cursor-wait disabled:opacity-70"
            >
              <div className="space-y-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
                  <User className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="font-display text-h2 font-bold text-ink-900">I am a patient</h2>
                <p className="text-body text-ink-600">
                  No sign-in needed. Describe your problem in your language.
                </p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-small font-semibold text-brand-700 group-hover:translate-x-1 transition-transform">
                {isStartingPatient ? "Starting patient session…" : "Continue as patient"}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              disabled={isLoading || isStartingPatient}
              onClick={handleChooseDoctor}
              className="role-chooser-card group relative flex flex-col items-start justify-between rounded-3xl border-2 border-ink-200 bg-white/95 p-7 text-left shadow-md transition-all duration-200 hover:border-brand-500 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 cursor-pointer min-h-[200px] disabled:cursor-wait disabled:opacity-70"
            >
              <div className="space-y-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-50 text-accent-600">
                  <Stethoscope className="h-6 w-6" aria-hidden="true" />
                </span>
                <h2 className="font-display text-h2 font-bold text-ink-900">I am a doctor</h2>
                <p className="text-body text-ink-600">
                  Sign in once. We will remember you on this device.
                </p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-small font-semibold text-brand-700 group-hover:translate-x-1 transition-transform">
                Continue as doctor
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </span>
            </button>
          </div>

          {choiceError && <p className="text-small font-semibold text-danger-700" role="alert">{choiceError}</p>}

          <div className="space-y-2 pt-2">
            <p className="text-small font-medium text-amber-800">
              Emergency? Call 112 now. SunoCare AI does not diagnose or prescribe.
            </p>
            <Link
              to="/home"
              className="inline-block text-small font-semibold text-brand-700 hover:underline"
            >
              Learn about SunoCare
            </Link>
          </div>
        </div>
      </main>

      <Modal
        open={confirmDoctorSignOut}
        onClose={() => setConfirmDoctorSignOut(false)}
        title="Switch to patient mode?"
      >
        <div className="space-y-4">
          <p className="text-body text-ink-700">
            You will be signed out as doctor on this browser.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirmDoctorSignOut(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleConfirmSwitchToPatient()}>
              Sign out &amp; continue as patient
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
