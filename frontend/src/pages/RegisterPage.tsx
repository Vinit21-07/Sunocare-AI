import { type FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { Eye, EyeOff, Stethoscope, User } from "lucide-react";
import { Navbar, PageContainer } from "../components/layout";
import { Alert, Button, Card, CardBody, Input } from "../components/ui";
import { useAuth } from "../features/auth/AuthContext";
import { ApiError, type UserRole } from "../lib/api";

interface FormErrors {
  full_name?: string;
  email?: string;
  password?: string;
  confirm_password?: string;
  accepted_terms?: string;
}

function getPasswordStrengthLabel(password: string): string {
  if (!password) return "At least 10 characters, including a letter and a number.";
  const hasLength = password.length >= 10;
  const hasLetter = /[A-Za-z]/.test(password);
  const hasNumber = /\d/.test(password);
  if (hasLength && hasLetter && hasNumber) {
    return password.length >= 14 ? "Strong password" : "Meets minimum requirements";
  }
  return "Needs at least 10 characters, one letter, and one number";
}

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState<UserRole>("patient");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateClient = (): FormErrors => {
    const errors: FormErrors = {};
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      errors.full_name = "Full name must be between 2 and 100 characters.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Enter a valid email address.";
    }
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      errors.password =
        "Password must be at least 10 characters and include a letter and a number.";
    }
    if (confirmPassword !== password) {
      errors.confirm_password = "Passwords do not match.";
    }
    if (!acceptedTerms) {
      errors.accepted_terms = "You must accept the prototype disclaimer to continue.";
    }
    return errors;
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setFormError(null);
    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const user = await register({
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role,
        accepted_terms: acceptedTerms,
      });
      navigate(user.role === "doctor" ? "/doctor" : "/patient", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setFieldErrors({
          full_name: err.fieldErrors.full_name,
          email: err.fieldErrors.email,
          password: err.fieldErrors.password,
          accepted_terms: err.fieldErrors.accepted_terms,
        });
      } else {
        setFormError("Unable to create account right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-page text-ink-900">
      <Navbar
        actions={
          <Link to="/login">
            <Button variant="ghost" size="sm">
              Sign in
            </Button>
          </Link>
        }
      />

      <PageContainer maxWidth="md" className="py-10 sm:py-12">
        <Card>
          <CardBody className="space-y-6 p-6 sm:p-8">
            <div className="space-y-1">
              <h1 className="text-h2 font-bold text-ink-900">Create your SunoCare AI account</h1>
              <p className="text-small text-ink-600">
                Choose whether you are registering as a patient or a doctor.
              </p>
            </div>

            {formError && (
              <Alert variant="danger" title="Registration failed">
                {formError}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {/* Role chooser */}
              <fieldset className="space-y-2">
                <legend className="text-small font-medium text-ink-800">Account role</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setRole("patient")}
                    aria-pressed={role === "patient"}
                    className={clsx(
                      "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer",
                      role === "patient"
                        ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
                        : "border-ink-200 bg-white hover:border-ink-300"
                    )}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                      <User className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-small font-semibold text-ink-900">Patient</p>
                      <p className="mt-0.5 text-caption text-ink-600">
                        Record symptoms in your language and review translated summaries.
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole("doctor")}
                    aria-pressed={role === "doctor"}
                    className={clsx(
                      "flex items-start gap-3 rounded-xl border p-4 text-left transition-colors cursor-pointer",
                      role === "doctor"
                        ? "border-brand-600 bg-brand-50/70 ring-1 ring-brand-600"
                        : "border-ink-200 bg-white hover:border-ink-300"
                    )}
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-brand-700">
                      <Stethoscope className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-small font-semibold text-ink-900">Doctor</p>
                      <p className="mt-0.5 text-caption text-ink-600">
                        Review patient intake summaries, edit notes, and reply.
                      </p>
                    </div>
                  </button>
                </div>

                {role === "doctor" && (
                  <Alert variant="warning">
                    Prototype: doctor accounts are not identity-verified
                  </Alert>
                )}
              </fieldset>

              <Input
                label="Full name"
                name="full_name"
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g., Aarav Kulkarni"
                error={fieldErrors.full_name}
              />

              <Input
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                error={fieldErrors.email}
              />

              <div className="space-y-1.5">
                <div className="relative">
                  <Input
                    label="Password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    hint={getPasswordStrengthLabel(password)}
                    error={fieldErrors.password}
                    className="pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-[34px] flex h-8 w-8 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-800 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <div className="relative">
                <Input
                  label="Confirm password"
                  name="confirm_password"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  error={fieldErrors.confirm_password}
                  className="pr-11"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                  className="absolute right-2.5 top-[34px] flex h-8 w-8 items-center justify-center rounded-md text-ink-500 hover:bg-ink-100 hover:text-ink-800 cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="flex items-start gap-3 rounded-xl border border-ink-200 bg-ink-50/50 p-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    aria-invalid={Boolean(fieldErrors.accepted_terms) || undefined}
                    className="mt-1 h-4 w-4 rounded border-ink-300 text-brand-600"
                  />
                  <span className="text-small text-ink-800">
                    I understand SunoCare AI is a prototype communication assistant, not medical
                    advice, and does not diagnose or prescribe.
                  </span>
                </label>
                {fieldErrors.accepted_terms && (
                  <p role="alert" className="text-caption font-medium text-danger-700">
                    {fieldErrors.accepted_terms}
                  </p>
                )}
              </div>

              <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
                Create account
              </Button>
            </form>

            <p className="text-center text-small text-ink-600">
              Already have an account?{" "}
              <Link to="/login" className="font-semibold text-brand-700 hover:underline">
                Sign in
              </Link>
            </p>
          </CardBody>
        </Card>
      </PageContainer>
    </div>
  );
}
