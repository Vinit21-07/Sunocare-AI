import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import {
  BarChart3,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Info,
  MessageSquare,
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
import { getDoctorUi } from "../content/doctorUi";
import {
  AIGeneratedBadge,
  Avatar,
  Badge,
  type BadgeVariant,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  ErrorState,
  Skeleton,
  StatCard,
  Tabs,
  type TabItem,
} from "../components/ui";
import { doctorNavItems } from "../config/navigation";
import { useAuth } from "../features/auth/AuthContext";
import {
  type ConsultationStatus,
  fetchDoctorDashboard,
  fetchDoctorQueue,
} from "../lib/api";

const statusVariant: Record<ConsultationStatus, BadgeVariant> = {
  draft: "neutral",
  submitted: "warning",
  reviewed: "info",
  replied: "success",
};

const statusLabel: Record<ConsultationStatus, string> = {
  draft: "Draft",
  submitted: "Awaiting review",
  reviewed: "Reviewed",
  replied: "Replied",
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
  const { user, logout, logoutAll } = useAuth();
  const navigate = useNavigate();
  const [activeScope, setActiveScope] = useState<"open" | "mine" | "replied">("open");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["doctor", "dashboard"],
    queryFn: fetchDoctorDashboard,
    refetchInterval: 20_000,
  });

  const queueQuery = useQuery({
    queryKey: ["doctor", "queue", activeScope],
    queryFn: () => fetchDoctorQueue(activeScope),
    refetchInterval: 20_000,
  });

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const handleSignOutEverywhere = async () => {
    await logoutAll();
    navigate("/doctor/login", { replace: true });
  };

  const fullName = data?.user.full_name ?? user?.full_name ?? "Doctor";
  const t = getDoctorUi(user?.interface_language);
  const totalSubmissions14d =
    data?.activity.reduce((sum, item) => sum + item.submitted_count, 0) ?? 0;

  return (
    <AppShell
      pageTitle={t.dashboard.title}
      navItems={doctorNavItems}
      userName={fullName}
      userRole="doctor"
      onSignOut={handleSignOut}
      onSignOutEverywhere={handleSignOutEverywhere}
    >
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-brand-700 via-brand-600 to-accent-600 p-6 text-white shadow-md sm:p-8">
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-8 h-40 w-40 text-white/10"
            viewBox="0 0 160 160"
            fill="currentColor"
          >
            <circle cx="80" cy="80" r="80" />
          </svg>
          <div className="relative">
            <p className="text-caption font-semibold uppercase tracking-wider text-brand-100">
              {t.dashboard.workspace}
            </p>
            <h1 className="mt-1 font-display text-h1 font-extrabold tracking-tight text-white">
              {t.dashboard.welcome}, {fullName}
            </h1>
            <p className="mt-1 text-body text-brand-50">
              {t.dashboard.intro}
            </p>
          </div>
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
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label={t.dashboard.open}
                value={data.counts.open}
                icon={<Clock className="h-5 w-5" aria-hidden="true" />}
              />
              <StatCard
                label={t.dashboard.mine}
                value={data.counts.mine}
                icon={<ClipboardCheck className="h-5 w-5" aria-hidden="true" />}
              />
              <StatCard
                label={t.dashboard.replied}
                value={data.counts.replied}
                icon={<MessageSquare className="h-5 w-5" aria-hidden="true" />}
              />
              <StatCard
                label={t.dashboard.total}
                value={data.counts.patients}
                icon={<Users className="h-5 w-5" aria-hidden="true" />}
              />
            </div>

            {/* Review Queue with Open / Mine / Replied tabs */}
            <Card>
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-h4 font-semibold text-ink-900">{t.dashboard.consultations}</h2>
                <Badge variant="neutral">{t.dashboard.autoRefresh}</Badge>
              </CardHeader>
              <CardBody className="space-y-4">
                <Tabs
                  activeTabId={activeScope}
                  onChange={(tabId) => setActiveScope(tabId as "open" | "mine" | "replied")}
                  items={
                    [
                      {
                        id: "open",
                        label: `Open queue (${data.counts.open})`,
                        content: null,
                      },
                      {
                        id: "mine",
                        label: `My patients (${data.counts.mine})`,
                        content: null,
                      },
                      {
                        id: "replied",
                        label: `Replied (${data.counts.replied})`,
                        content: null,
                      },
                    ] satisfies TabItem[]
                  }
                />

                {queueQuery.isLoading ? (
                  <Skeleton variant="rectangular" className="h-32 rounded-xl" />
                ) : (queueQuery.data?.length ?? 0) === 0 ? (
                  <EmptyState
                    icon={<Clock className="h-6 w-6" aria-hidden="true" />}
                    title="No consultations in this list"
                    description={
                      activeScope === "open"
                        ? "No new patient consultations are waiting to be claimed."
                        : activeScope === "mine"
                        ? "Claim a consultation from the Open queue to review it here."
                        : "Consultations you have replied to will appear here."
                    }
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
                            <th className="py-2.5 px-4 text-right">Submitted (IST)</th>
                            <th className="py-2.5 pl-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-ink-100 text-small">
                          {(queueQuery.data ?? []).map((item) => (
                            <tr
                              key={item.id}
                              className="odd:bg-white even:bg-ink-50/40 hover:bg-brand-50/40 transition-colors"
                            >
                              <td className="py-3.5 pr-4 font-medium text-ink-900">
                                <Link
                                  to={`/doctor/consultations/${item.id}`}
                                  className="flex items-center gap-2.5 hover:text-brand-700"
                                >
                                  <Avatar name={item.patient_name} size="sm" />
                                  <span>{item.patient_name}</span>
                                </Link>
                              </td>
                              <td className="py-3.5 px-4">
                                <Badge variant={statusVariant[item.status]}>
                                  {statusLabel[item.status]}
                                </Badge>
                              </td>
                              <td className="py-3.5 px-4 text-right text-ink-600">
                                {formatIndiaDateTime(item.submitted_at)}
                              </td>
                              <td className="py-3.5 pl-4 text-right">
                                <Link
                                  to={`/doctor/consultations/${item.id}`}
                                  className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:underline"
                                >
                                  Open <ChevronRight className="h-4 w-4" aria-hidden="true" />
                                </Link>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Mobile stacked cards */}
                    <ul className="space-y-3 md:hidden">
                      {(queueQuery.data ?? []).map((item) => (
                        <li key={item.id}>
                          <Link
                            to={`/doctor/consultations/${item.id}`}
                            className="block rounded-xl border border-ink-200 bg-ink-50/40 p-4 space-y-2 hover:border-brand-300"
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
                          </Link>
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
                            <defs>
                              <linearGradient id="sunocareBarGrad" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#2563eb" stopOpacity={1} />
                                <stop offset="100%" stopColor="#0d9488" stopOpacity={0.85} />
                              </linearGradient>
                            </defs>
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
                              fill="url(#sunocareBarGrad)"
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
