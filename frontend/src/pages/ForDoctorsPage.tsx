import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { PageContainer, PublicLayout, Section } from "../components/layout";
import { AIGeneratedBadge, Alert, Badge, Button, Card, CardBody } from "../components/ui";
import { ResponsiveImageSlot } from "../components/ui/ResponsiveImageSlot";
import { imageSlots } from "../content/site";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export function ForDoctorsPage() {
  useDocumentMeta({
    title: "For Doctors — SunoCare AI",
    description:
      "How SunoCare AI gives doctors structured, verifiable patient intake summaries while keeping clinicians in full control.",
  });

  return (
    <PublicLayout breadcrumbLabel="For doctors">
      <PageContainer className="py-10 sm:py-14 space-y-12">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <Badge variant="info">For Doctors</Badge>
            <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
              Structured intake summaries you can verify and edit
            </h1>
            <p className="text-body text-ink-700">
              Review the patient&apos;s original statement alongside a clearly labelled{" "}
              <AIGeneratedBadge className="mx-1" /> translation and structured facts.
            </p>
            <Link to="/register">
              <Button variant="primary" size="lg">
                Create doctor account
              </Button>
            </Link>
          </div>
          <div className="lg:col-span-6">
            <ResponsiveImageSlot slot={imageSlots["doctor-reviewing-tablet"]} />
          </div>
        </div>

        <Alert variant="info" title="Documentation assistant only">
          SunoCare AI never diagnoses conditions or recommends or prescribes medication. Doctors
          can edit and correct everything.
        </Alert>

        <Section title="Planned MVP capabilities for doctors">
          <Card>
            <CardBody>
              <ul className="space-y-3 text-body text-ink-700">
                {[
                  "Read structured symptom summaries where each fact links to a supporting transcript quote",
                  "See unmentioned details explicitly marked as 'not stated' instead of guessed",
                  "Edit or correct any extracted detail and write a reply translated for the patient",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="mt-1 h-5 w-5 shrink-0 text-brand-600"
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </Section>
      </PageContainer>
    </PublicLayout>
  );
}
