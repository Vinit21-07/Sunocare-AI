import { type ReactNode, useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import { startGuestSession, type UserRole } from "../../lib/api";
import { getSavedRole } from "../../lib/roleStorage";
import { PageContainer } from "../layout";
import { Spinner } from "../ui";

export interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: UserRole;
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, isLoading, refreshUser } = useAuth();
  const location = useLocation();
  const [autoStarting, setAutoStarting] = useState(false);
  const [autoStartError, setAutoStartError] = useState(false);

  const savedRole = getSavedRole();

  // Auto-start guest session if savedRole is patient and no valid guest session exists
  useEffect(() => {
    if (
      requiredRole === "patient" &&
      !isLoading &&
      !user &&
      savedRole === "patient" &&
      !autoStarting &&
      !autoStartError
    ) {
      setAutoStarting(true);
      void startGuestSession()
        .then(() => refreshUser())
        .catch(() => setAutoStartError(true))
        .finally(() => setAutoStarting(false));
    }
  }, [requiredRole, isLoading, user, savedRole, autoStarting, autoStartError, refreshUser]);

  if (isLoading || autoStarting) {
    return (
      <PageContainer className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-small text-ink-600">
          <Spinner size="md" label="Checking session" />
          <span>Checking session...</span>
        </div>
      </PageContainer>
    );
  }

  if (!user) {
    if (requiredRole === "doctor") {
      const next = encodeURIComponent(`${location.pathname}${location.search}`);
      return <Navigate to={`/doctor/login?next=${next}`} replace />;
    }
    if (requiredRole === "patient" && savedRole === "patient") {
      if (autoStartError) {
        return (
          <PageContainer className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
            <p className="text-body font-semibold text-danger-700" role="alert">
              We could not start a patient session. Please check your connection and try again.
            </p>
            <button
              type="button"
              onClick={() => setAutoStartError(false)}
              className="min-h-[48px] rounded-full bg-brand-700 px-5 font-semibold text-white hover:bg-brand-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 focus-visible:ring-offset-2"
            >
              Try again
            </button>
          </PageContainer>
        );
      }
      return null;
    }
    return <Navigate to="/" replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    const homeForRole = user.role === "doctor" ? "/doctor" : "/patient";
    return <Navigate to={homeForRole} replace />;
  }

  return <>{children}</>;
}
