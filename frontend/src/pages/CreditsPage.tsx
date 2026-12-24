import { PageContainer, PublicLayout, Section } from "../components/layout";
import { Card, CardBody } from "../components/ui";
import { imageSlots } from "../content/site";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export function CreditsPage() {
  useDocumentMeta({
    title: "Credits — SunoCare AI",
    description: "Image attributions and open-source software acknowledgements for SunoCare AI.",
  });

  return (
    <PublicLayout breadcrumbLabel="Credits">
      <PageContainer className="py-10 sm:py-14 space-y-10">
        <div className="max-w-2xl space-y-3">
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            Credits &amp; acknowledgements
          </h1>
          <p className="text-body text-ink-600">
            Image slots and open-source libraries used in the SunoCare AI prototype.
          </p>
        </div>

        <Section title="Image slots">
          <Card>
            <CardBody>
              <ul className="divide-y divide-ink-100 text-small">
                {Object.values(imageSlots).map((slot) => (
                  <li key={slot.id} className="py-3 first:pt-0 last:pb-0">
                    <p className="font-semibold text-ink-900">{slot.filename}</p>
                    <p className="text-caption text-ink-600">
                      Status: Placeholder active until licensed Pexels/Unsplash WebP is placed in{" "}
                      <code>frontend/public/images/{slot.filename}</code>.
                    </p>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </Section>

        <Section title="Open-source software">
          <Card>
            <CardBody className="text-small text-ink-700">
              Built with React, TypeScript, Vite, Tailwind CSS, TanStack Query, Lucide Icons,
              Recharts, FastAPI, SQLAlchemy, Alembic, PostgreSQL, Argon2, and FFmpeg.
            </CardBody>
          </Card>
        </Section>
      </PageContainer>
    </PublicLayout>
  );
}
