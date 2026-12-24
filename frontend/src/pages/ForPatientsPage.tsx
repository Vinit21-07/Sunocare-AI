import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { PageContainer, PublicLayout, Section } from "../components/layout";
import { Badge, Button, Card, CardBody } from "../components/ui";
import { ResponsiveImageSlot } from "../components/ui/ResponsiveImageSlot";
import { imageSlots } from "../content/site";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export function ForPatientsPage() {
  useDocumentMeta({
    title: "For Patients — SunoCare AI",
    description:
      "How SunoCare AI helps patients record symptoms in their preferred language and confirm summaries.",
  });

  return (
    <PublicLayout breadcrumbLabel="For patients">
      <PageContainer className="py-10 sm:py-14 space-y-12">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="lg:col-span-6 space-y-4">
            <Badge variant="info">For Patients</Badge>
            <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
              Speak in your own language, with your words preserved
            </h1>
            <p className="text-body text-ink-700">
              SunoCare AI lets you share your symptoms naturally without needing to translate them
              into English yourself.
            </p>
            <Link to="/register">
              <Button variant="primary" size="lg">
                Get started
              </Button>
            </Link>
          </div>
          <div className="lg:col-span-6">
            <ResponsiveImageSlot slot={imageSlots["patient-voice-phone"]} />
          </div>
        </div>

        <Section title="Planned MVP capabilities for patients">
          <div className="grid gap-6 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <CardBody>
                <ul className="space-y-3 text-body text-ink-700">
                  {[
                    "Record voice symptoms directly from your browser",
                    "Review your original transcript, AI translation, and extracted facts before confirming",
                    "Receive the doctor's reply translated and spoken aloud in your language",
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
            <div className="lg:col-span-5">
              <ResponsiveImageSlot slot={imageSlots["family-caregiver"]} />
            </div>
          </div>
        </Section>
      </PageContainer>
    </PublicLayout>
  );
}
