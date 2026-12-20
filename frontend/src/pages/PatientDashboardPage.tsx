import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  Languages,
  Mic,
  Stethoscope,
} from "lucide-react";
import { AppShell } from "../components/layout";
import {
  Alert,
  Badge,
  type BadgeVariant,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  LanguageChip,
  Skeleton,
  StatCard,
} from "../components/ui";
import { patientNavItems } from "../config/navigation";
import { useAuth } from "../features/auth/AuthContext";
import { type ConsultationStatus, fetchPatientDashboard } from "../lib/api";

const statusBadgeVariant: Record<ConsultationStatus, BadgeVariant> = {
  draft: "neutral",
  submitted: "warning",
  reviewed: "success",
};

const statusLabel: Record<ConsultationStatus, string> = {
  draft: "Draft",
  submitted: "Awaiting review",
  reviewed: "Reviewed",
};

const howItWorksSteps = [
  {
    title: "Speak in your language",
    description: "Share your symptoms naturally using your voice.",
    icon: Mic,
  },
  {
    title: "AI translates",
    description: "Your words are preserved verbatim alongside an AI-labelled translation.",
    icon: Languages,
  },
  {
    title: "You confirm",
    description: "Review every detail and confirm accuracy before sharing.",
    icon: CheckCircle2,
  },
  {
    title: "Doctor reviews",
    description: "Your doctor checks, corrects if needed, and replies clearly.",
    icon: Stethoscope,
  },
];

const languageLabels: Record<string, { native: string; english: string }> = {
  "mr-IN": { native: "मराठी", english: "Marathi" },
  "hi-IN": { native: "हिन्दी", english: "Hindi" },
  "en-IN": { native: "English", english: "English" },
};

function formatDate(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function PatientDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["patient", "dashboard"],
    queryFn: fetchPatientDashboard,
  });

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const fullName = data?.user.full_name ?? user?.full_name ?? "Patient";
  const firstName = fullName.trim().split(/\s+/)[0] || "there";
  const chosenLang = data?.preferred_language
    ? languageLabels[data.preferred_language]
    : undefined;

  return (
    <AppShell
      pageTitle="Patient Dashboard"
      navItems={patientNavItems}
      userName={fullName}
      userRole="patient"
      onSignOut={handleSignOut}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-h1 font-bold text-ink-900">Hello, {firstName}</h1>
            <p className="mt-1 text-body text-ink-600">
              Track your consultations and see when your doctor has reviewed them.
            </p>
          </div>
          {chosenLang && (
            <LanguageChip
              nativeName={chosenLang.native}
              englishName={chosenLang.english}
            />
          )}
        </div>

        {!isLoading && !isError && data && !data.profile_complete && (
          <Alert variant="warning" title="Complete your profile: choose your preferred language">
            <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
              <span>
                Select your preferred consultation language so SunoCare AI knows how to transcribe
                and translate for you.
              </span>
              <Link to="/patient/profile">
                <Button variant="secondary" size="sm">
                  Go to profile
                </Button>
              </Link>
            </div>
          </Alert>
        )}

        <Alert variant="info" title="Safety reminder">
          SunoCare AI helps you communicate with your doctor. It does not diagnose or give medical
          advice. In an emergency, call 112 (India&apos;s emergency number) or go to the nearest
          hospital.
        </Alert>

        {isLoading && (
          <div className="space-y-6" aria-label="Loading dashboard">
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
              <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
              <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
            </div>
            <Skeleton variant="rectangular" className="h-48 rounded-2xl" />
          </div>
        )}

        {isError && (
          <ErrorState
            title="Could not load dashboard"
            message="We could not fetch your consultation summary right now. Please try again."
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && data && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Total consultations"
                value={data.counts.total}
                icon={<ClipboardList className="h-5 w-5" aria-hidden="true" />}
              />
              <StatCard
                label="Awaiting doctor review"
                value={data.counts.submitted}
                icon={<Clock className="h-5 w-5" aria-hidden="true" />}
              />
              <StatCard
                label="Reviewed by doctor"
                value={data.counts.reviewed}
                icon={<FileCheck2 className="h-5 w-5" aria-hidden="true" />}
              />
            </div>

            <Card>
              <CardHeader className="flex items-center justify-between gap-2">
                <h2 className="text-h4 font-semibold text-ink-900">Recent consultations</h2>
                {data.counts.draft > 0 && (
                  <Badge variant="neutral">{data.counts.draft} draft</Badge>
                )}
              </CardHeader>
              <CardBody>
                {data.recent_consultations.length === 0 ? (
                  // TEMPORARY_PLACEHOLDER: Step 13 replaces this empty state with a working "Start consultation" action.
                  <EmptyState
                    icon={<ClipboardList className="h-6 w-6" aria-hidden="true" />}
                    title="No consultations yet"
                    description="No consultations yet. Voice consultations are not available in this prototype build yet."
                  />
                ) : (
                  <ul className="divide-y divide-ink-100">
                    {data.recent_consultations.map((consultation) => (
                      <li
                        key={consultation.id}
                        className="flex flex-col gap-2 py-3.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="text-small font-semibold text-ink-900">
                            Consultation{" "}
                            <span className="font-mono text-caption text-ink-500">
                              #{consultation.id.slice(0, 8)}
                            </span>
                          </p>
                          <p className="text-caption text-ink-600">
                            Created {formatDate(consultation.created_at)}
                          </p>
                        </div>
                        <Badge variant={statusBadgeVariant[consultation.status]}>
                          {statusLabel[consultation.status]}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </CardBody>
            </Card>
          </>
        )}

        <Card>
          <CardHeader>
            <h2 className="text-h4 font-semibold text-ink-900">
              How SunoCare AI works for you
            </h2>
          </CardHeader>
          <CardBody>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {howItWorksSteps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.title}
                    className="rounded-xl border border-ink-100 bg-ink-50/50 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="text-caption font-bold text-ink-400">
                        0{index + 1}
                      </span>
                    </div>
                    <h3 className="text-small font-semibold text-ink-900">{step.title}</h3>
                    <p className="text-caption text-ink-600">{step.description}</p>
                  </div>
                );
              })}
            </div>
          </CardBody>
        </Card>
      </div>
    </AppShell>
  );
}
