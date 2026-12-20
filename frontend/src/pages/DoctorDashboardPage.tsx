import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import {
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Info,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "../components/layout";
import {
  AIGeneratedBadge,
  Badge,
  type BadgeVariant,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  Skeleton,
  StatCard,
} from "../components/ui";
import { doctorNavItems } from "../config/navigation";
import { useAuth } from "../features/auth/AuthContext";
import { type ConsultationStatus, fetchDoctorDashboard } from "../lib/api";

const statusVariant: Record<ConsultationStatus, BadgeVariant> = {
  draft: "neutral",
  submitted: "warning",
  reviewed: "success",
};

const statusLabel: Record<ConsultationStatus, string> = {
  draft: "Draft",
  submitted: "Awaiting review",
  reviewed: "Reviewed",
};

function formatIndiaDateTime(isoString: string | null): string {
  if (!isoString) return "Not stated";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return isoString;
  return date.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(dateStr: string): string {
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "2-digit",
    month: "short",
  });
}

export function DoctorDashboardPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["doctor", "dashboard"],
    queryFn: fetchDoctorDashboard,
  });

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const fullName = data?.user.full_name ?? user?.full_name ?? "Doctor";
  const totalSubmissions14d =
    data?.activity.reduce((sum, item) => sum + item.submitted_count, 0) ?? 0;

  return (
    <AppShell
      pageTitle="Doctor Dashboard"
      navItems={doctorNavItems}
      userName={fullName}
      userRole="doctor"
      onSignOut={handleSignOut}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-h1 font-bold text-ink-900">Welcome, {fullName}</h1>
          <p className="mt-1 text-body text-ink-600">
            Review submitted patient intake summaries and track recent activity.
          </p>
        </div>

        {isLoading && (
          <div className="space-y-6" aria-label="Loading doctor dashboard">
            <div className="grid gap-4 sm:grid-cols-3">
              <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
              <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
              <Skeleton variant="rectangular" className="h-28 rounded-2xl" />
            </div>
            <Skeleton variant="rectangular" className="h-56 rounded-2xl" />
            <Skeleton variant="rectangular" className="h-64 rounded-2xl" />
          </div>
        )}

        {isError && (
          <ErrorState
            title="Could not load doctor dashboard"
            message="We could not fetch your review queue right now. Please try again."
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && data && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard
                label="Awaiting review"
                value={data.counts.awaiting_review}
                icon={<Clock className="h-5 w-5" aria-hidden="true" />}
              />
              <StatCard
                label="Reviewed"
                value={data.counts.reviewed}
                icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
              />
              <StatCard
                label="Patients"
                value={data.counts.patients}
                icon={<Users className="h-5 w-5" aria-hidden="true" />}
              />
            </div>

            {/* Review Queue */}
            <Card>
              <CardHeader className="flex items-center justify-between gap-2">
                <h2 className="text-h4 font-semibold text-ink-900">Review queue</h2>
                <Badge variant="neutral">{data.queue.length} shown</Badge>
              </CardHeader>
              <CardBody>
                {data.queue.length === 0 ? (
                  <EmptyState
                    icon={<Clock className="h-6 w-6" aria-hidden="true" />}
                    title="Queue is clear"
                    description="No consultations are waiting for your review."
                  />
                ) : (
                  <>
                    {/* Desktop table */}
                    <div className="hidden md:block overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-ink-200 text-caption font-semibold uppercase tracking-wider text-ink-500">
                            <th className="py-2.5 pr-4">Patient</th>
                            <th className="py-2.5 px-4">Status</th>
                            <th className="py-2.5 pl-4 text-right">Submitted (IST)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ink-100 text-small">
                          {data.queue.map((item) => (
                            <tr key={item.id}>
                              <td className="py-3.5 pr-4 font-medium text-ink-900">
                                {item.patient_name}
                              </td>
                              <td className="py-3.5 px-4">
                                <Badge variant={statusVariant[item.status]}>
                                  {statusLabel[item.status]}
                                </Badge>
                              </td>
                              <td className="py-3.5 pl-4 text-right text-ink-600">
                                {formatIndiaDateTime(item.submitted_at)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile stacked cards */}
                    <ul className="space-y-3 md:hidden">
                      {data.queue.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-xl border border-ink-200 bg-ink-50/40 p-4 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-small font-semibold text-ink-900">
                              {item.patient_name}
                            </p>
                            <Badge variant={statusVariant[item.status]}>
                              {statusLabel[item.status]}
                            </Badge>
                          </div>
                          <p className="text-caption text-ink-600">
                            Submitted: {formatIndiaDateTime(item.submitted_at)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </CardBody>
            </Card>

            <div className="grid gap-6 lg:grid-cols-12">
              {/* 14-day Activity Chart */}
              <Card className="lg:col-span-7">
                <CardHeader>
                  <h2 className="text-h4 font-semibold text-ink-900">
                    Submissions over the last 14 days
                  </h2>
                </CardHeader>
                <CardBody>
                  {totalSubmissions14d === 0 ? (
                    <EmptyState
                      icon={<BarChart3 className="h-6 w-6" aria-hidden="true" />}
                      title="No submissions in the last 14 days"
                      description="Daily submission counts will appear here once patients submit consultations."
                    />
                  ) : (
                    <div
                      role="region"
                      aria-label={`Submissions over the last 14 days: ${totalSubmissions14d} total submissions`}
                    >
                      <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={data.activity.map((point) => ({
                              ...point,
                              label: formatShortDate(point.date),
                            }))}
                            margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                            <XAxis
                              dataKey="label"
                              tick={{ fill: "#64748b", fontSize: 12 }}
                              tickLine={false}
                              axisLine={{ stroke: "#cbd5e1" }}
                            />
                            <YAxis
                              allowDecimals={false}
                              tick={{ fill: "#64748b", fontSize: 12 }}
                              tickLine={false}
                              axisLine={false}
                            />
                            <Tooltip
                              cursor={{ fill: "#eff6ff" }}
                              contentStyle={{
                                backgroundColor: "#ffffff",
                                borderColor: "#cbd5e1",
                                borderRadius: "0.75rem",
                                fontSize: "0.875rem",
                              }}
                              formatter={(value) => [value, "Submissions"]}
                            />
                            <Bar
                              dataKey="submitted_count"
                              name="Submissions"
                              fill="#2563eb"
                              radius={[6, 6, 0, 0]}
                            />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>

                      {/* Accessible text alternative for screen readers */}
                      <table className="sr-only">
                        <caption>Daily consultation submissions over the last 14 days</caption>
                        <thead>
                          <tr>
                            <th scope="col">Date</th>
                            <th scope="col">Submissions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {data.activity.map((point) => (
                            <tr key={point.date}>
                              <td>{point.date}</td>
                              <td>{point.submitted_count}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardBody>
              </Card>

              {/* Recently Reviewed */}
              <Card className="lg:col-span-5">
                <CardHeader>
                  <h2 className="text-h4 font-semibold text-ink-900">Recently reviewed</h2>
                </CardHeader>
                <CardBody>
                  {data.recent_reviewed.length === 0 ? (
                    <EmptyState
                      icon={<CheckCircle2 className="h-6 w-6" aria-hidden="true" />}
                      title="No reviewed consultations yet"
                      description="Consultations you review will appear here."
                    />
                  ) : (
                    <ul className="divide-y divide-ink-100">
                      {data.recent_reviewed.map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-small font-semibold text-ink-900">
                              {item.patient_name}
                            </p>
                            <p className="text-caption text-ink-600">
                              Submitted: {formatIndiaDateTime(item.submitted_at)}
                            </p>
                          </div>
                          <Badge variant={statusVariant[item.status]}>
                            {statusLabel[item.status]}
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardBody>
              </Card>
            </div>
          </>
        )}

        {/* Consultation overview & safeguards card */}
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Info className="h-5 w-5 text-brand-600" aria-hidden="true" />
              <h2 className="text-h4 font-semibold text-ink-900">
                What you will see in a consultation
              </h2>
            </div>
            <AIGeneratedBadge />
          </CardHeader>
          <CardBody className="space-y-2 text-small text-ink-700">
            <p>
              Each consultation will display the patient&apos;s original statement verbatim, an{" "}
              <span className="font-semibold text-ink-900">AI-generated</span> translation clearly
              labelled, and a structured summary that you can review, edit, and correct.
            </p>
            <p className="text-ink-600">
              SunoCare AI is a communication and documentation assistant—it never diagnoses
              conditions or recommends or prescribes medication.
            </p>
          </CardBody>
        </Card>
      </div>
    </AppShell>
  );
}
