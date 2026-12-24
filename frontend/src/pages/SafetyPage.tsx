import { PageContainer, PublicLayout, Section } from "../components/layout";
import { Alert, Card, CardBody } from "../components/ui";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

export function SafetyPage() {
  useDocumentMeta({
    title: "Safety & Privacy — SunoCare AI",
    description:
      "Healthcare safeguards, privacy practices, and honest prototype limitations of SunoCare AI.",
  });

  return (
    <PublicLayout breadcrumbLabel="Safety">
      <PageContainer className="py-10 sm:py-14 space-y-10">
        <div className="max-w-3xl space-y-3">
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            Safety &amp; privacy safeguards
          </h1>
          <p className="text-body text-ink-600">
            SunoCare AI is a communication and documentation assistant—not a doctor. It never
            diagnoses conditions and never recommends or prescribes medication.
          </p>
        </div>

        <Alert variant="info" title="Emergency notice">
          SunoCare AI is a hackathon prototype and must not be used for emergencies. In an
          emergency in India, call 112 or go to the nearest hospital.
        </Alert>

        <Section title="What the AI does and does not do">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardBody className="space-y-2">
                <h3 className="font-display text-h4 font-bold text-ink-900">What it does</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-small text-ink-700">
                  <li>Preserves the patient&apos;s original statement verbatim</li>
                  <li>Labels AI translations and extracted facts as AI-generated</li>
                  <li>Marks unmentioned details as &ldquo;not stated&rdquo;</li>
                  <li>Requires patient confirmation and allows doctor edits</li>
                </ul>
              </CardBody>
            </Card>
            <Card>
              <CardBody className="space-y-2">
                <h3 className="font-display text-h4 font-bold text-ink-900">What it never does</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-small text-ink-700">
                  <li>Never diagnoses any medical condition</li>
                  <li>Never recommends or prescribes medication or dosages</li>
                  <li>Never invents symptoms, allergies, or timelines</li>
                  <li>Never hides uncertain or contradictory details</li>
                </ul>
              </CardBody>
            </Card>
          </div>
        </Section>

        <Section title="Current security & data handling (true today)">
          <Card>
            <CardBody className="space-y-2 text-small text-ink-700">
              <p>
                Passwords are hashed with <strong>Argon2id</strong>, sessions use{" "}
                <strong>HS256 JWTs in HttpOnly cookies</strong>, and audio uploads on{" "}
                <code>/api/audio/check</code> are processed in temporary files and{" "}
                <strong>immediately deleted</strong>.
              </p>
              <p className="text-ink-600">
                <strong>Known prototype limitations:</strong> in-memory per-process login rate
                limiter, no email verification, no password reset, no doctor identity
                verification, no refresh tokens, and no immutable audit log yet.
              </p>
            </CardBody>
          </Card>
        </Section>
      </PageContainer>
    </PublicLayout>
  );
}
