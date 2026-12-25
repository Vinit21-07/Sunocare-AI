import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { CheckCircle2, Eye, EyeOff, ShieldCheck, Stethoscope } from "lucide-react";
import { Alert, Button, Input, Tabs } from "../components/ui";
import { useAuth } from "../features/auth/AuthContext";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { ApiError } from "../lib/api";
import { setSavedRole } from "../lib/roleStorage";

interface LoginErrors {
  email?: string;
  password?: string;
}

interface RegisterErrors {
  full_name?: string;
  email?: string;
  password?: string;
  confirm_password?: string;
  accepted_terms?: string;
}

export function DoctorLoginPage({ initialTab = "signin" }: { initialTab?: "signin" | "register" }) {
  useDocumentMeta({
    title: "Doctor Sign In — SunoCare AI",
    description: "Sign in or create a doctor account on SunoCare AI.",
  });

  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const rawNext = searchParams.get("next") || (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || "/doctor";
  const nextPath = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/doctor";

  const [activeTab, setActiveTab] = useState<"signin" | "register">(initialTab);

  // Login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [loginErrors, setLoginErrors] = useState<LoginErrors>({});
  const [loginFormError, setLoginFormError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  // Register state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirm, setRegConfirm] = useState("");
  const [regTerms, setRegTerms] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [regErrors, setRegErrors] = useState<RegisterErrors>({});
  const [regFormError, setRegFormError] = useState<string | null>(null);
  const [isRegistering, setIsRegistering] = useState(false);

  const loginEmailRef = useRef<HTMLInputElement>(null);
  const loginPasswordRef = useRef<HTMLInputElement>(null);
  const regNameRef = useRef<HTMLInputElement>(null);
  const regEmailRef = useRef<HTMLInputElement>(null);
  const regPasswordRef = useRef<HTMLInputElement>(null);
  const regConfirmRef = useRef<HTMLInputElement>(null);
  const regTermsRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user?.role === "doctor") {
      setSavedRole("doctor");
      navigate(nextPath, { replace: true });
    }
  }, [user, navigate, nextPath]);

  const handleLoginSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isLoggingIn) return;

    setLoginFormError(null);
    const errors: LoginErrors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (!password) {
      errors.password = "Enter your password.";
    }

    if (Object.keys(errors).length > 0) {
      setLoginErrors(errors);
      if (errors.email) loginEmailRef.current?.focus();
      else if (errors.password) loginPasswordRef.current?.focus();
      return;
    }

    setLoginErrors({});
    setIsLoggingIn(true);
    try {
      await login({
        email: email.trim().toLowerCase(),
        password,
        remember,
      });
      setSavedRole("doctor");
      navigate(nextPath, { replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setLoginFormError(err.message);
      } else {
        setLoginFormError("Email or password is incorrect");
      }
      loginEmailRef.current?.focus();
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isRegistering) return;

    setRegFormError(null);
    const errors: RegisterErrors = {};
    if (regName.trim().length < 2 || regName.trim().length > 100) {
      errors.full_name = "Full name must be between 2 and 100 characters.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmail.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (regPassword.length < 10 || !/[A-Za-z]/.test(regPassword) || !/\d/.test(regPassword)) {
      errors.password = "Password must be at least 10 characters with a letter and a number.";
    }
    if (regConfirm !== regPassword) {
      errors.confirm_password = "Passwords do not match.";
    }
    if (!regTerms) {
      errors.accepted_terms = "You must accept the prototype disclaimer to continue.";
    }

    if (Object.keys(errors).length > 0) {
      setRegErrors(errors);
      if (errors.full_name) regNameRef.current?.focus();
      else if (errors.email) regEmailRef.current?.focus();
      else if (errors.password) regPasswordRef.current?.focus();
      else if (errors.confirm_password) regConfirmRef.current?.focus();
      else if (errors.accepted_terms) regTermsRef.current?.focus();
      return;
    }

    setRegErrors({});
    setIsRegistering(true);
    try {
      await register({
        full_name: regName.trim(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
        role: "doctor",
        accepted_terms: regTerms,
        remember,
      });
      setSavedRole("doctor");
      navigate(nextPath, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setRegFormError(err.message);
        setRegErrors({
          full_name: err.fieldErrors.full_name,
          email: err.fieldErrors.email,
          password: err.fieldErrors.password,
          accepted_terms: err.fieldErrors.accepted_terms,
        });
        if (err.fieldErrors.full_name) regNameRef.current?.focus();
        else if (err.fieldErrors.email) regEmailRef.current?.focus();
        else if (err.fieldErrors.password) regPasswordRef.current?.focus();
        else if (err.fieldErrors.accepted_terms) regTermsRef.current?.focus();
      } else {
        setRegFormError("Unable to create account right now.");
      }
    } finally {
      setIsRegistering(false);
    }
  };

  const handleSwitchToPatient = () => {
    setSavedRole("patient");
    navigate("/start");
  };

  const signInForm = (
    <form onSubmit={handleLoginSubmit} noValidate className="space-y-4">
      {loginFormError && (
        <Alert variant="danger" title="Sign in failed">
          {loginFormError}
        </Alert>
      )}

      <Input
        ref={loginEmailRef}
        label="Email address"
        name="email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        placeholder="doctor@clinic.in"
        error={loginErrors.email}
      />

      <div className="relative">
        <Input
          ref={loginPasswordRef}
          label="Password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          error={loginErrors.password}
          className="pr-11"
        />
        <button
          type="button"
          onClick={() => setShowPassword((prev) => !prev)}
          aria-label={showPassword ? "Hide password" : "Show password"}
          className="absolute right-2 top-[30px] flex h-9 w-9 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-800 cursor-pointer"
        >
          {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      <div className="space-y-1">
        <label className="flex items-center gap-2.5 text-small font-medium text-ink-800 cursor-pointer">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-600"
          />
          <span>Keep me signed in on this device</span>
        </label>
        <p className="pl-6 text-caption text-ink-500">Untick this on a shared computer.</p>
      </div>

      <Button type="submit" variant="primary" size="lg" className="w-full" loading={isLoggingIn}>
        Sign in
      </Button>
    </form>
  );

  const registerForm = (
    <form onSubmit={handleRegisterSubmit} noValidate className="space-y-4">
      <Alert variant="warning">Prototype: accounts are not verified</Alert>

      {regFormError && (
        <Alert variant="danger" title="Registration failed">
          {regFormError}
        </Alert>
      )}

      <Input
        ref={regNameRef}
        label="Full name"
        name="full_name"
        autoComplete="name"
        value={regName}
        onChange={(e) => setRegName(e.target.value)}
        placeholder="Dr. Aarav Kulkarni"
        error={regErrors.full_name}
      />

      <Input
        ref={regEmailRef}
        label="Email address"
        name="reg_email"
        type="email"
        autoComplete="email"
        value={regEmail}
        onChange={(e) => setRegEmail(e.target.value)}
        placeholder="doctor@clinic.in"
        error={regErrors.email}
      />

      <div className="relative">
        <Input
          ref={regPasswordRef}
          label="Password"
          name="reg_password"
          type={showRegPassword ? "text" : "password"}
          autoComplete="new-password"
          value={regPassword}
          onChange={(e) => setRegPassword(e.target.value)}
          placeholder="At least 10 characters"
          error={regErrors.password}
          className="pr-11"
        />
        <button
          type="button"
          onClick={() => setShowRegPassword((prev) => !prev)}
          aria-label={showRegPassword ? "Hide password" : "Show password"}
          className="absolute right-2 top-[30px] flex h-9 w-9 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-800 cursor-pointer"
        >
          {showRegPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      <Input
        ref={regConfirmRef}
        label="Confirm password"
        name="confirm_password"
        type={showRegPassword ? "text" : "password"}
        autoComplete="new-password"
        value={regConfirm}
        onChange={(e) => setRegConfirm(e.target.value)}
        placeholder="Re-enter your password"
        error={regErrors.confirm_password}
      />

      <div className="space-y-1">
        <label className="flex items-start gap-2.5 text-small text-ink-700 cursor-pointer">
          <input
            ref={regTermsRef}
            type="checkbox"
            checked={regTerms}
            onChange={(e) => setRegTerms(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-600"
          />
          <span>
            I understand SunoCare AI is a prototype communication assistant, not medical advice, and
            does not diagnose or prescribe.
          </span>
        </label>
        {regErrors.accepted_terms && (
          <p className="text-caption font-medium text-danger-700" role="alert">
            {regErrors.accepted_terms}
          </p>
        )}
      </div>

      <div className="space-y-1">
        <label className="flex items-center gap-2.5 text-small font-medium text-ink-800 cursor-pointer">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-4 w-4 rounded border-ink-300 text-brand-600 focus:ring-brand-600"
          />
          Keep me signed in on this device
        </label>
        <p className="pl-6 text-caption text-ink-500">Untick this on a shared computer.</p>
      </div>

      <Button type="submit" variant="primary" size="lg" className="w-full" loading={isRegistering}>
        Create doctor account
      </Button>
    </form>
  );

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white">
      {/* Left 50% (Desktop) / 180px Banner (Mobile/Tablet) */}
      <div
        aria-hidden="true"
        className="doctor-auth-hero-background relative h-[180px] lg:h-auto lg:min-h-screen bg-cover overflow-hidden"
        style={{ backgroundImage: "url('/images/auth-hero.jpg')" }}
      >
        <div className="absolute inset-0 bg-gradient-to-t from-ink-950/90 via-ink-900/40 to-ink-900/20" />

        <div className="relative z-10 flex h-full flex-col justify-between p-6 lg:p-12 text-white">
          <Link
            to="/home"
            className="inline-flex w-fit items-center gap-2.5 rounded-full bg-ink-950/45 px-3.5 py-1.5 backdrop-blur-sm text-white"
          >
            <Stethoscope className="h-4 w-4 text-teal-300" />
            <span className="font-display text-small font-bold">SunoCare AI</span>
          </Link>

          <div className="hidden lg:block space-y-4 max-w-md">
            <h2 className="font-display text-4xl font-extrabold leading-tight text-white">
              Every patient, <span className="font-serif italic font-semibold">understood</span>.
            </h2>
            <p className="text-body text-white/90">
              Review patient symptoms in clear English alongside their preserved original words.
            </p>
            <ul className="space-y-2 text-small text-white/90">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-300 shrink-0" />
                <span>Original words kept</span>
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-300 shrink-0" />
                <span>Patient confirms first</span>
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-teal-300 shrink-0" />
                <span>Doctor approves</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Right 50%: Centered Form */}
      <main className="flex flex-col items-center justify-center px-4 py-8 sm:px-8">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="space-y-1">
            <h1 className="font-display text-h2 font-extrabold text-ink-900">
              Doctor Portal
            </h1>
            <p className="text-small text-ink-600">
              Sign in once to review patient consultations on this device.
            </p>
          </div>

          <Tabs
            activeTabId={activeTab}
            onChange={(id) => setActiveTab(id as "signin" | "register")}
            items={[
              { id: "signin", label: "Sign in", content: signInForm },
              { id: "register", label: "Create doctor account", content: registerForm },
            ]}
          />

          <div className="border-t border-ink-200 pt-4 text-center">
            <button
              type="button"
              onClick={handleSwitchToPatient}
              className="text-small font-semibold text-brand-700 hover:underline cursor-pointer"
            >
              Not a doctor? I am a patient
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
