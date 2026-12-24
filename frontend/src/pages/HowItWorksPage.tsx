import { CheckCircle2, Languages, Mic, Stethoscope } from "lucide-react";
import { PageContainer, PublicLayout } from "../components/layout";
import { AIGeneratedBadge, Badge, Card, CardBody } from "../components/ui";
import { useDocumentMeta } from "../hooks/useDocumentMeta";

const steps = [
  {
    step: "01",
    title: "Patient records symptoms in their preferred language",
    description:
      "Using the browser microphone recorder, the patient speaks naturally. Audio is validated and normalised to 16 kHz mono WAV without persisting raw recordings.",
    preview: "Recording: 00:18 / 02:00 · Marathi (mr-IN)",
    icon: Mic,
  },
  {
    step: "02",
    title: "Backend transcribes, translates, and extracts structured facts",
    description:
      "AI outputs are always labelled as AI-generated, and every extracted fact links back to a supporting transcript quote. Unmentioned fields are stored as 'not stated'.",
    preview: "Symptoms: Fever, sore throat · Allergies: not stated",
    icon: Languages,
    aiLabel: true,
  },
  {
    step: "03",
    title: "Patient reviews and confirms",
    description:
      "Before sending to the doctor, the patient reviews their original statement alongside the AI translation and confirms accuracy.",
    preview: "Status: Patient confirmed",
    icon: CheckCircle2,
  },
  {
    step: "04",
    title: "Doctor reviews, edits, and replies",
    description:
      "The doctor can edit any extracted detail, write a reply, and have it translated and spoken aloud for the patient.",
    preview: "Status: Reviewed by doctor",
    icon: Stethoscope,
  },
];

export function HowItWorksPage() {
  useDocumentMeta({
    title: "How It Works — SunoCare AI",
    description:
      "Step-by-step walkthrough of the SunoCare AI multilingual consultation and documentation flow.",
  });

  return (
    <PublicLayout breadcrumbLabel="How it works">
      <PageContainer className="py-10 sm:py-14 space-y-10">
        <div className="max-w-2xl space-y-3">
          <Badge variant="info">Consultation Flow</Badge>
          <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900">
            How SunoCare AI works
          </h1>
          <p className="text-body text-ink-600">
            Every step is designed to preserve the patient&apos;s original words and keep both
            patients and doctors in control.
          </p>
        </div>

        <div className="relative space-y-6 before:absolute before:left-6 before:top-4 before:bottom-4 before:w-0.5 before:bg-brand-200 sm:before:left-8">
          {steps.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.step} className="relative pl-16 sm:pl-20">
                <span className="absolute left-0 top-1 flex h-12 w-12 items-center justify-center rounded-2xl border border-brand-200 bg-white text-brand-600 shadow-sm sm:h-16 sm:w-16">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </span>
                <Card>
                  <CardBody className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-caption font-bold uppercase tracking-wider text-brand-700">
                        Step {item.step}
                      </span>
                      {item.aiLabel && <AIGeneratedBadge />}
                    </div>
                    <h2 className="font-display text-h3 font-bold text-ink-900">{item.title}</h2>
                    <p className="text-body text-ink-700">{item.description}</p>
                    <div className="rounded-xl border border-ink-200 bg-ink-50/70 px-4 py-2.5 text-small text-ink-800">
                      <span className="font-mono text-caption text-ink-500 mr-2">Preview:</span>
                      {item.preview}
                    </div>
                    <p className="text-caption text-ink-500">
                      Illustration of the interface. Not real patient data.
                    </p>
                  </CardBody>
                </Card>
              </div>
            );
          })}
        </div>
      </PageContainer>
    </PublicLayout>
  );
}
