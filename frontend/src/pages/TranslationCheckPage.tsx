import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { AppShell } from "../components/layout";
import { TranslationPanel } from "../components/translate/TranslationPanel";
import { Skeleton } from "../components/ui";
import { patientNavItems } from "../config/navigation";
import { useAuth } from "../features/auth/AuthContext";
import { fetchAiStatus } from "../lib/api";

export function TranslationCheckPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const aiStatusQuery = useQuery({
    queryKey: ["ai", "status"],
    queryFn: fetchAiStatus,
  });

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  return (
    <AppShell
      pageTitle="Translation Check"
      navItems={patientNavItems}
      userName={user?.full_name ?? "Patient"}
      userRole="patient"
      onSignOut={handleSignOut}
    >
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-h1 font-bold text-ink-900">Translation check</h1>
          <p className="mt-1 text-body text-ink-600">
            Test Marathi and Hindi to English translation with safety warnings and original-text
            preservation.
          </p>
        </div>

        {aiStatusQuery.isLoading ? (
          <Skeleton variant="rectangular" className="h-64 rounded-2xl" />
        ) : (
          <TranslationPanel
            translationConfigured={aiStatusQuery.data?.translation_configured ?? false}
          />
        )}
      </div>
    </AppShell>
  );
}
