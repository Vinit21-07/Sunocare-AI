import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { PageContainer, PublicLayout } from "../components/layout";
import {
  Badge,
  Button,
  Card,
  CardBody,
  EmptyState,
  ErrorState,
  Input,
  Skeleton,
} from "../components/ui";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { fetchLanguages, type LanguageStatus } from "../lib/api";

type FilterOption = "all" | "in_development" | "planned";

export function LanguagesPublicPage() {
  useDocumentMeta({
    title: "Languages — SunoCare AI",
    description:
      "Live language rollout status for SunoCare AI across English and India's 22 scheduled languages.",
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterOption>("all");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["public", "languages"],
    queryFn: fetchLanguages,
  });

  const counts = useMemo(() => {
    const items = data ?? [];
    return {
      total: items.length,
      inDev: items.filter((l) => l.status === "in_development").length,
      planned: items.filter((l) => l.status === "planned").length,
    };
  }, [data]);

  const filtered = useMemo(() => {
    const items = data ?? [];
    const q = search.trim().toLowerCase();
    return items.filter((lang) => {
      if (filter !== "all" && lang.status !== filter) return false;
      if (!q) return true;
      return (
        lang.english_name.toLowerCase().includes(q) ||
        lang.native_name.toLowerCase().includes(q)
      );
    });
  }, [data, filter, search]);

  const badgeForStatus = (status: LanguageStatus) => {
    if (status === "tested") return <Badge variant="success">Tested</Badge>;
    if (status === "in_development") return <Badge variant="info">In development</Badge>;
    return <Badge variant="neutral">Planned</Badge>;
  };

  return (
    <PublicLayout breadcrumbLabel="Languages">
      <PageContainer className="py-10 sm:py-14 space-y-8">
        <div className="max-w-3xl space-y-3">
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            Languages &amp; rollout status
          </h1>
          <p className="text-body text-ink-600">
            A language moves from <strong>Planned</strong> to <strong>In development</strong>{" "}
            when backend adapters are wired, and to <strong>Tested</strong> only after end-to-end
            speech-to-text, translation, and text-to-speech verification.
          </p>
        </div>

        {isLoading && (
          <div className="grid gap-4 sm:grid-cols-3" aria-label="Loading languages">
            <Skeleton variant="rectangular" className="h-24 rounded-2xl" />
            <Skeleton variant="rectangular" className="h-24 rounded-2xl" />
            <Skeleton variant="rectangular" className="h-24 rounded-2xl" />
          </div>
        )}

        {isError && (
          <ErrorState
            title="Could not load languages"
            message="Unable to fetch the language list from the backend."
            onRetry={() => void refetch()}
          />
        )}

        {!isLoading && !isError && data && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="neutral">Total: {counts.total}</Badge>
              <Badge variant="info">In development: {counts.inDev}</Badge>
              <Badge variant="neutral">Planned: {counts.planned}</Badge>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="relative w-full max-w-md">
                <Input
                  label="Search languages"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by English or native name..."
                  className="pl-10"
                />
                <Search
                  className="pointer-events-none absolute left-3 top-[38px] h-4 w-4 text-ink-400"
                  aria-hidden="true"
                />
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter languages">
                {(
                  [
                    { id: "all", label: `All (${counts.total})` },
                    { id: "in_development", label: `In development (${counts.inDev})` },
                    { id: "planned", label: `Planned (${counts.planned})` },
                  ] as const
                ).map((opt) => (
                  <Button
                    key={opt.id}
                    type="button"
                    size="sm"
                    variant={filter === opt.id ? "primary" : "secondary"}
                    onClick={() => setFilter(opt.id)}
                  >
                    {opt.label}
                  </Button>
                ))}
              </div>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                title="No matching languages"
                description="Try clearing your search or switching the status filter."
              />
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {filtered.map((lang) => (
                  <Card key={lang.code}>
                    <CardBody className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-h4 font-semibold text-ink-900">{lang.native_name}</p>
                        <p className="text-small text-ink-600">{lang.english_name}</p>
                        <p className="mt-1 text-caption text-ink-400">{lang.script}</p>
                      </div>
                      {badgeForStatus(lang.status)}
                    </CardBody>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
      </PageContainer>
    </PublicLayout>
  );
}
