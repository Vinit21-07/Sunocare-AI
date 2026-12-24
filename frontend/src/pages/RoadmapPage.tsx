import { PageContainer, PublicLayout } from "../components/layout";
import { Badge, Card, CardBody, CardHeader } from "../components/ui";
import { roadmapStages, type RoadmapStatus } from "../content/roadmap";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

function badgeVariantFor(status: RoadmapStatus) {
  if (status === "In development") return "info";
  if (status === "Research") return "warning";
  return "neutral";
}

export function RoadmapPage() {
  useDocumentMeta({
    title: "Roadmap — SunoCare AI",
    description:
      "Phased development roadmap for SunoCare AI from functional MVP to advanced accessibility.",
  });

  return (
    <PublicLayout breadcrumbLabel="Roadmap">
      <PageContainer className="py-10 sm:py-14 space-y-10">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            Product roadmap
          </h1>
          <p className="text-body text-ink-600">
            Honest phased plan showing what is currently in development, what is planned next, and
            what is in early research.
          </p>
        </div>

        <div className="space-y-6">
          {roadmapStages.map((stage) => (
            <Card key={stage.stage}>
              <CardHeader className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-caption font-bold uppercase tracking-wider text-brand-700">
                    {stage.stage}
                  </p>
                  <h2 className="font-display text-h3 font-bold text-ink-900">{stage.title}</h2>
                </div>
                <Badge variant={badgeVariantFor(stage.status)}>{stage.status}</Badge>
              </CardHeader>
              <CardBody className="space-y-3">
                <p className="text-body text-ink-700">{stage.summary}</p>
                <ul className="list-disc pl-5 space-y-1.5 text-small text-ink-600">
                  {stage.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </CardBody>
            </Card>
          ))}
        </div>
      </PageContainer>
    </PublicLayout>
  );
}
