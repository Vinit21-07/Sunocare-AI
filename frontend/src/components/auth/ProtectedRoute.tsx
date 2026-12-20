import { type ReactNode } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../../features/auth/AuthContext";
import { type UserRole } from "../../lib/api";
import { PageContainer } from "../layout";
import { ErrorState, Spinner } from "../ui";

export interface ProtectedRouteProps {
  children: ReactNode;
  requiredRole?: UserRole;
}

export function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (isLoading) {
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
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredRole && user.role !== requiredRole) {
    const homeForRole = user.role === "doctor" ? "/doctor" : "/patient";
    return (
      <PageContainer maxWidth="md" className="py-16">
        <ErrorState
          title="Access denied"
          message="You don't have access to this page"
          retryLabel="Go to my dashboard"
          onRetry={() => navigate(homeForRole)}
        />
      </PageContainer>
    );
  }

  return <>{children}</>;
}
