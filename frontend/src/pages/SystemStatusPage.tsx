import { useQuery } from "@tanstack/react-query";
import { fetchSystemHealth } from "../lib/api";

export function SystemStatusPage() {
  const { data, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["system-health"],
    queryFn: fetchSystemHealth,
    retry: 1,
  });

  const backendReachable = !isLoading && !isError && data?.status === "ok";

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700">
              SunoCare AI
            </p>
            <h1 className="text-2xl font-bold text-slate-900">System Status</h1>
          </div>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            {isFetching ? "Checking..." : "Refresh"}
          </button>
        </div>

        {isLoading && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">
            Checking backend and database connectivity...
          </div>
        )}

        {isError && (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4">
            <p className="text-sm font-semibold text-red-800">Backend unreachable</p>
            <p className="mt-1 text-sm text-red-700">
              Could not reach the FastAPI backend health endpoint. Verify the backend container is
              running and VITE_API_BASE_URL is configured correctly.
            </p>
          </div>
        )}

        {!isLoading && (
          <dl className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between px-4 py-3">
              <dt className="text-sm font-medium text-slate-600">Backend reachable</dt>
              <dd
                className={`text-sm font-semibold ${
                  backendReachable ? "text-emerald-700" : "text-red-700"
                }`}
              >
                {backendReachable ? "Yes" : "No"}
              </dd>
            </div>

            {data && (
              <>
                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-sm font-medium text-slate-600">Database status</dt>
                  <dd
                    className={`text-sm font-semibold ${
                      data.database === "ok" ? "text-emerald-700" : "text-red-700"
                    }`}
                  >
                    {data.database}
                  </dd>
                </div>

                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-sm font-medium text-slate-600">AI provider</dt>
                  <dd className="text-sm font-mono text-slate-900">{data.ai_provider}</dd>
                </div>

                <div className="flex items-center justify-between px-4 py-3">
                  <dt className="text-sm font-medium text-slate-600">AI configured</dt>
                  <dd
                    className={`text-sm font-semibold ${
                      data.ai_configured ? "text-emerald-700" : "text-amber-700"
                    }`}
                  >
                    {data.ai_configured ? "Yes" : "AI not configured"}
                  </dd>
                </div>
              </>
            )}
          </dl>
        )}

        <p className="mt-6 text-xs text-slate-500">
          Temporary infrastructure verification view (Step 2). No clinical or AI features are
          enabled yet.
        </p>
      </section>
    </main>
  );
}
