import { type FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { Navbar, PageContainer } from "../components/layout";
import { Alert, Button, Card, CardBody, Input } from "../components/ui";
import { useAuth } from "../features/auth/AuthContext";
import { ApiError } from "../lib/api";

interface LocationState {
  from?: { pathname?: string };
}

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LocationState | null) ?? null;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setErrorMessage(null);
    if (!email.trim() || !password) {
      setErrorMessage("Please enter both your email and password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const user = await login({
        email: email.trim().toLowerCase(),
        password,
      });
      const fallbackPath = user.role === "doctor" ? "/doctor" : "/patient";
      const targetPath = state?.from?.pathname || fallbackPath;
      navigate(targetPath, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Unable to sign in right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-page text-ink-900">
      <Navbar
        actions={
          <Link to="/register">
            <Button variant="primary" size="sm">
              Get started
            </Button>
          </Link>
        }
      />

      <PageContainer maxWidth="md" className="py-10 sm:py-16">
        <Card>
          <CardBody className="space-y-6 p-6 sm:p-8">
            <div className="space-y-1">
              <h1 className="text-h2 font-bold text-ink-900">Sign in to SunoCare AI</h1>
              <p className="text-small text-ink-600">
                Enter your email and password to access your workspace.
              </p>
            </div>

            {errorMessage && (
              <Alert variant="danger" title="Sign in failed">
                {errorMessage}
              </Alert>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              <Input
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />

              <div className="relative">
                <Input
                  label="Password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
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

              <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
                Sign in
              </Button>
            </form>

            <p className="text-center text-small text-ink-600">
              Need an account?{" "}
              <Link to="/register" className="font-semibold text-brand-700 hover:underline">
                Create one
              </Link>
            </p>
          </CardBody>
        </Card>
      </PageContainer>
    </div>
  );
}
