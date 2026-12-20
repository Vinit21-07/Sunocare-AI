import { Link, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { Navbar, PageContainer } from "../components/layout";
import { Badge, Button, Card, CardBody } from "../components/ui";
import { useAuth } from "../features/auth/AuthContext";

// TEMPORARY_PLACEHOLDER: Replaced by real PatientDashboard (Step 6) and DoctorDashboard (Step 7).
export function RoleDashboardPlaceholderPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface-page text-ink-900">
      <Navbar
        links={[{ label: "Home", to: "/" }]}
        actions={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleSignOut()}
            leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          >
            Sign out
          </Button>
        }
      />

      <PageContainer maxWidth="md" className="py-12">
        <Card>
          <CardBody className="space-y-4 p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="info" className="capitalize">
                {user?.role ?? "user"}
              </Badge>
              <Badge variant="neutral">Dashboard Placeholder</Badge>
            </div>

            <h1 className="text-h2 font-bold text-ink-900">
              Welcome, {user?.full_name}
            </h1>
            <p className="text-body text-ink-600">
              You are signed in as <span className="font-medium text-ink-900">{user?.email}</span>{" "}
              with the <span className="font-medium text-ink-900">{user?.role}</span> role.
              Your full dashboard is being built in the next development steps.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                variant="secondary"
                onClick={() => void handleSignOut()}
                leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
              >
                Sign out
              </Button>
              <Link to="/">
                <Button variant="ghost">Back to home</Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      </PageContainer>
    </div>
  );
}
