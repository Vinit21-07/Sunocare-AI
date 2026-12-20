import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  Hand,
  HeartHandshake,
  Languages,
  MessageSquareQuote,
  Mic,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from "lucide-react";
import clsx from "clsx";
import { Navbar, PageContainer, Section, type NavbarLink } from "../components/layout";
import {
  AIGeneratedBadge,
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  LanguageChip,
} from "../components/ui";
import { useAuth } from "../features/auth/AuthContext";
import { useReveal } from "../hooks/useReveal";

const landingNavLinks: NavbarLink[] = [
  { label: "How it works", to: "#how-it-works" },
  { label: "For patients", to: "#for-patients" },
  { label: "For doctors", to: "#for-doctors" },
  { label: "Safety", to: "#safety" },
  { label: "Languages", to: "#languages" },
];

const howItWorksSteps = [
  {
    step: "01",
    title: "Patient speaks in their language",
    description:
      "Patients record their symptoms naturally in their preferred language instead of struggling with unfamiliar medical terms.",
    icon: Mic,
  },
  {
    step: "02",
    title: "AI transcribes and translates",
    description:
      "The backend transcribes the audio, translates it with an AI-generated label, and extracts structured facts linked to transcript quotes.",
    icon: Languages,
  },
  {
    step: "03",
    title: "Patient reviews and confirms",
    description:
      "Before sharing, the patient reviews their original words alongside the structured summary and confirms accuracy.",
    icon: CheckCircle2,
  },
  {
    step: "04",
    title: "Doctor reviews the structured summary and replies",
    description:
      "Doctors can inspect, edit, and correct any detail, then reply—with the reply translated and spoken back to the patient.",
    icon: Stethoscope,
  },
];

const safetySafeguards = [
  {
    title: "Never diagnoses or prescribes",
    description:
      "SunoCare AI is strictly a communication and documentation assistant. It never diagnoses conditions or recommends medication.",
    icon: ShieldAlert,
  },
  {
    title: "Original words always preserved",
    description:
      "The patient's exact original statement is always kept verbatim beside every AI translation and summary.",
    icon: MessageSquareQuote,
  },
  {
    title: "AI output always labelled",
    description:
      "Every AI-generated translation and extracted fact carries a visible AI-generated label so nothing is mistaken for direct speech.",
    icon: FileCheck2,
  },
  {
    title: "Patient confirms first",
    description:
      "Patients review and confirm important details in their own words before the intake summary is finalized.",
    icon: UserCheck,
  },
  {
    title: "Doctor can review and correct everything",
    description:
      "Clinicians remain in full control and can edit or override any part of the generated documentation.",
    icon: ShieldCheck,
  },
  {
    title: "Uncertain details flagged, never guessed",
    description:
      "Contradictory or unclear details are flagged for review, and unmentioned fields are recorded as 'not stated'.",
    icon: HeartHandshake,
  },
];

const plannedCapabilities = [
  {
    title: "Other 20 scheduled Indian languages",
    detail: "Planned for phased evaluation and testing after Marathi, Hindi, and English.",
  },
  {
    title: "Regional dialects & mixed-language speech",
    detail: "Planned support for code-switched and regional speech patterns.",
  },
  {
    title: "Indian Sign Language (camera-based)",
    detail: "Research stage — planned exploration for accessible visual intake.",
  },
  {
    title: "Text & pictogram communication",
    detail: "Planned visual and text-based intake options for non-verbal or low-literacy workflows.",
  },
  {
    title: "Caregiver-assisted mode",
    detail: "Planned workflow allowing a family member or caregiver to assist during intake.",
  },
];

function RevealBlock({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <div
      ref={ref}
      className={clsx(
        "transition-all duration-200 ease-out",
        visible ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3",
        className
      )}
    >
      {children}
    </div>
  );
}

export function LandingPage() {
  const { user, logout } = useAuth();
  const dashboardPath = user?.role === "doctor" ? "/doctor" : "/patient";

  const navActions = user ? (
    <>
      <span className="text-small font-medium text-ink-700 px-2">{user.full_name}</span>
      <Link to={dashboardPath}>
        <Button variant="primary" size="sm">
          Dashboard
        </Button>
      </Link>
      <Button variant="ghost" size="sm" onClick={() => void logout()}>
        Sign out
      </Button>
    </>
  ) : (
    <>
      <Link to="/login">
        <Button variant="ghost" size="sm">
          Sign in
        </Button>
      </Link>
      <Link to="/register">
        <Button variant="primary" size="sm">
          Get started
        </Button>
      </Link>
    </>
  );

  return (
    <div className="min-h-screen flex flex-col bg-surface-page text-ink-900 overflow-x-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-small focus:font-semibold focus:text-white focus:shadow-md"
      >
        Skip to main content
      </a>

      <Navbar links={landingNavLinks} actions={navActions} />

      <main id="main-content" className="flex-1">
        {/* Hero */}
        <section className="border-b border-ink-200/70 bg-gradient-to-b from-white via-surface-page to-surface-page">
          <PageContainer className="py-12 sm:py-16 lg:py-20">
            <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <div className="lg:col-span-6 space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="info">Hackathon Prototype</Badge>
                  <Badge variant="neutral">In Development</Badge>
                </div>

                <h1 className="text-display font-bold tracking-tight text-ink-900 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.18]">
                  Breaking the language barrier between patients and doctors in India
                </h1>

                <p className="text-body text-ink-700 max-w-xl">
                  SunoCare AI helps patients share symptoms in their own language and helps doctors
                  review clear, verified clinical documentation. SunoCare AI is a communication and
                  documentation assistant and does not diagnose or prescribe.
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link to="/register">
                    <Button
                      variant="primary"
                      size="lg"
                      rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    >
                      Get started
                    </Button>
                  </Link>
                  <a href="#how-it-works">
                    <Button variant="secondary" size="lg">
                      See how it works
                    </Button>
                  </a>
                </div>
              </div>

              {/* Code-drawn two-sided conversation illustration */}
              <div className="lg:col-span-6">
                <Card className="border-brand-200/80 shadow-md overflow-hidden">
                  <CardHeader className="flex flex-wrap items-center justify-between gap-2 bg-brand-50/60">
                    <div className="flex items-center gap-2">
                      <svg
                        width="20"
                        height="20"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                        className="text-brand-600 shrink-0"
                      >
                        <rect width="24" height="24" rx="6" fill="currentColor" fillOpacity="0.14" />
                        <path
                          d="M12 6v12M6 12h12"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span className="text-small font-semibold text-ink-900">
                        Multilingual Consultation View
                      </span>
                    </div>
                    <Badge variant="success">Patient Confirmed</Badge>
                  </CardHeader>

                  <CardBody className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="rounded-xl border border-ink-200 bg-ink-50/60 p-4">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-caption font-semibold uppercase tracking-wider text-ink-600">
                            Original Statement
                          </span>
                          <LanguageChip nativeName="मराठी" englishName="Marathi" />
                        </div>
                        <p className="text-body font-medium text-ink-900">
                          &ldquo;मला गेल्या तीन दिवसांपासून ताप आणि घशात खवखव आहे.&rdquo;
                        </p>
                      </div>

                      <div className="rounded-xl border border-info-200 bg-info-50/50 p-4">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-caption font-semibold uppercase tracking-wider text-info-800">
                            English Translation
                          </span>
                          <AIGeneratedBadge />
                        </div>
                        <p className="text-body text-ink-800">
                          &ldquo;I have had a fever and a sore throat for the past three days.&rdquo;
                        </p>
                      </div>
                    </div>

                    <div className="rounded-xl border border-ink-200 bg-white p-3.5 text-small">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <span className="font-semibold text-ink-900">
                          Structured Intake Facts
                        </span>
                        <AIGeneratedBadge />
                      </div>
                      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-caption text-ink-700">
                        <div>
                          <dt className="inline font-semibold text-ink-900">Symptoms: </dt>
                          <dd className="inline">Fever, sore throat</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-ink-900">Duration: </dt>
                          <dd className="inline">3 days</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-ink-900">Allergies: </dt>
                          <dd className="inline">not stated</dd>
                        </div>
                        <div>
                          <dt className="inline font-semibold text-ink-900">Current meds: </dt>
                          <dd className="inline">not stated</dd>
                        </div>
                      </dl>
                    </div>

                    <p className="text-caption text-ink-500 text-center">
                      Illustration of how a conversation is displayed. Not real patient data.
                    </p>
                  </CardBody>
                </Card>
              </div>
            </div>
          </PageContainer>
        </section>

        {/* The Problem */}
        <PageContainer className="py-12 sm:py-16 space-y-16 sm:space-y-20">
          <RevealBlock>
            <Section
              title="The problem"
              description="Why language barriers affect everyday clinical communication."
            >
              <div id="problem" className="scroll-mt-20">
                <Card>
                  <CardBody className="grid gap-6 md:grid-cols-2 md:items-center">
                    <div className="space-y-3">
                      <h3 className="text-h4 font-semibold text-ink-900">
                        Critical details get lost when patients and doctors do not share a language
                      </h3>
                      <p className="text-body text-ink-700">
                        Across India, patients frequently visit clinics where the doctor speaks a
                        different regional language or documents notes in English. Patients may
                        struggle to describe symptom timelines, existing conditions, or medication
                        history, while clinicians have limited time to bridge the gap manually.
                      </p>
                    </div>
                    <div className="rounded-xl border border-ink-200 bg-ink-50/70 p-5 space-y-2.5">
                      <p className="text-small font-semibold text-ink-900">
                        What SunoCare AI focuses on:
                      </p>
                      <ul className="space-y-2 text-small text-ink-700">
                        <li className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>Letting patients speak in their own words</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>Preserving original statements alongside AI translations</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>Keeping both patient confirmation and doctor review in the loop</span>
                        </li>
                      </ul>
                    </div>
                  </CardBody>
                </Card>
              </div>
            </Section>
          </RevealBlock>

          {/* How It Works */}
          <RevealBlock>
            <div id="how-it-works" className="scroll-mt-20">
              <Section
                title="How it works"
                description="Four transparent steps from spoken symptoms to doctor-verified reply."
              >
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {howItWorksSteps.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Card key={item.step} className="h-full">
                        <CardBody className="flex flex-col gap-3">
                          <div className="flex items-center justify-between">
                            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                              <Icon className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <span className="text-caption font-bold text-ink-400">
                              STEP {item.step}
                            </span>
                          </div>
                          <h3 className="text-h4 font-semibold text-ink-900">{item.title}</h3>
                          <p className="text-small text-ink-600">{item.description}</p>
                        </CardBody>
                      </Card>
                    );
                  })}
                </div>
              </Section>
            </div>
          </RevealBlock>

          {/* For Patients & For Doctors */}
          <RevealBlock>
            <Section
              title="Built for both sides of the consultation"
              description="Planned MVP capabilities grounded in the SunoCare AI architecture."
            >
              <div className="grid gap-6 md:grid-cols-2">
                <div id="for-patients" className="scroll-mt-20">
                  <Card className="h-full">
                    <CardHeader className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                          <Users className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <h3 className="text-h4 font-semibold text-ink-900">For patients</h3>
                      </div>
                      <Badge variant="neutral">Planned</Badge>
                    </CardHeader>
                    <CardBody>
                      <ul className="space-y-3 text-small text-ink-700">
                        <li className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>Record voice symptoms directly from the browser</span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>
                            Review your original transcript, AI translation, and extracted facts
                            before confirming
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>
                            Receive the doctor&apos;s reply translated and spoken aloud in your
                            language
                          </span>
                        </li>
                      </ul>
                    </CardBody>
                  </Card>
                </div>

                <div id="for-doctors" className="scroll-mt-20">
                  <Card className="h-full">
                    <CardHeader className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                          <Stethoscope className="h-5 w-5" aria-hidden="true" />
                        </span>
                        <h3 className="text-h4 font-semibold text-ink-900">For doctors</h3>
                      </div>
                      <Badge variant="neutral">Planned</Badge>
                    </CardHeader>
                    <CardBody>
                      <ul className="space-y-3 text-small text-ink-700">
                        <li className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>
                            Read structured symptom summaries where each fact links to a supporting
                            transcript quote
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>
                            See unmentioned details explicitly marked as &ldquo;not stated&rdquo;
                            instead of guessed
                          </span>
                        </li>
                        <li className="flex items-start gap-2.5">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-brand-600"
                            aria-hidden="true"
                          />
                          <span>
                            Edit or correct any extracted detail and write a reply that is
                            translated for the patient
                          </span>
                        </li>
                      </ul>
                    </CardBody>
                  </Card>
                </div>
              </div>
            </Section>
          </RevealBlock>

          {/* Safety and Trust */}
          <RevealBlock>
            <div id="safety" className="scroll-mt-20">
              <Section
                title="Safety and trust"
                description="Non-negotiable healthcare safeguards built into the system rules."
              >
                <Alert variant="info" title="Communication & documentation assistant only">
                  SunoCare AI is a communication and documentation assistant and does not diagnose
                  or prescribe.
                </Alert>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {safetySafeguards.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Card key={item.title} className="h-full">
                        <CardBody className="space-y-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-success-50 text-success-700">
                            <Icon className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <h3 className="text-h4 font-semibold text-ink-900">{item.title}</h3>
                          <p className="text-small text-ink-600">{item.description}</p>
                        </CardBody>
                      </Card>
                    );
                  })}
                </div>
              </Section>
            </div>
          </RevealBlock>

          {/* Languages and Accessibility */}
          <RevealBlock>
            <div id="languages" className="scroll-mt-20">
              <Section
                title="Languages and accessibility"
                description="Honest rollout status — we only claim support for languages that are implemented and tested."
              >
                <div className="grid gap-6 lg:grid-cols-12">
                  <Card className="lg:col-span-5">
                    <CardHeader className="flex items-center justify-between gap-2">
                      <h3 className="text-h4 font-semibold text-ink-900">First MVP languages</h3>
                      <Badge variant="info">In development</Badge>
                    </CardHeader>
                    <CardBody className="space-y-4">
                      <p className="text-small text-ink-600">
                        Marathi, Hindi, and English are the first languages being built and
                        evaluated for speech-to-text, translation, and text-to-speech.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <LanguageChip nativeName="मराठी" englishName="Marathi" />
                        <LanguageChip nativeName="हिन्दी" englishName="Hindi" />
                        <LanguageChip nativeName="English" englishName="English" />
                      </div>
                    </CardBody>
                  </Card>

                  <Card className="lg:col-span-7">
                    <CardHeader className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Hand className="h-5 w-5 text-brand-600" aria-hidden="true" />
                        <h3 className="text-h4 font-semibold text-ink-900">
                          Additional languages &amp; accessibility modes
                        </h3>
                      </div>
                      <Badge variant="neutral">Planned</Badge>
                    </CardHeader>
                    <CardBody>
                      <ul className="divide-y divide-ink-100">
                        {plannedCapabilities.map((item) => (
                          <li
                            key={item.title}
                            className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                          >
                            <div>
                              <p className="text-small font-semibold text-ink-900">{item.title}</p>
                              <p className="text-caption text-ink-600">{item.detail}</p>
                            </div>
                            <Badge variant="neutral" className="self-start sm:self-center shrink-0">
                              Planned
                            </Badge>
                          </li>
                        ))}
                      </ul>
                    </CardBody>
                  </Card>
                </div>
              </Section>
            </div>
          </RevealBlock>

          {/* Final Call-to-Action Band */}
          <RevealBlock>
            <section
              aria-label="Get started"
              className="rounded-2xl border border-brand-200 bg-gradient-to-r from-brand-600 to-brand-700 px-6 py-10 text-white shadow-md sm:px-10 sm:py-12"
            >
              <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
                <div className="max-w-2xl space-y-2">
                  <h2 className="text-h2 font-bold text-white">
                    Follow the SunoCare AI build
                  </h2>
                  <p className="text-body text-brand-100">
                    Explore our system status or check back as patient and doctor accounts roll out
                    in the next development step.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link to="/register">
                    <Button
                      variant="secondary"
                      size="lg"
                      rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                    >
                      Get started
                    </Button>
                  </Link>
                  <Link to="/login">
                    <Button
                      variant="ghost"
                      size="lg"
                      className="text-white hover:bg-white/15 hover:text-white"
                    >
                      Sign in
                    </Button>
                  </Link>
                </div>
              </div>
            </section>
          </RevealBlock>
        </PageContainer>
      </main>

      <footer className="border-t border-ink-200 bg-white">
        <PageContainer className="py-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="text-small font-bold text-ink-900">SunoCare AI</p>
              <p className="text-caption text-ink-600">
                SunoCare AI is a communication and documentation assistant and does not diagnose or
                prescribe.
              </p>
              <p className="text-caption text-ink-500">
                Hackathon prototype — features marked Planned are not yet implemented.
              </p>
            </div>
            <div className="flex items-center gap-4 text-small">
              <Link
                to="/status"
                className="font-medium text-brand-700 hover:text-brand-800 hover:underline"
              >
                System status
              </Link>
            </div>
          </div>
        </PageContainer>
      </footer>
    </div>
  );
}
