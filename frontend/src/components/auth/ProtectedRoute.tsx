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

  const savedRole = getSavedRole();

  // Auto-start guest session if savedRole is patient and no valid guest session exists
  useEffect(() => {
    if (
      requiredRole === "patient" &&
      !isLoading &&
      !user &&
      savedRole === "patient" &&
      !autoStarting
    ) {
      setAutoStarting(true);
      void startGuestSession()
        .then(() => refreshUser())
        .finally(() => setAutoStarting(false));
    }
  }, [requiredRole, isLoading, user, savedRole, autoStarting, refreshUser]);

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
