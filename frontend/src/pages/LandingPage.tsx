import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Languages,
  MessageSquareQuote,
  Mic,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  Users,
} from "lucide-react";
import { PageContainer, PublicLayout, Section } from "../components/layout";
import { OrbVisual } from "../components/three/OrbVisual";
import {
  AIGeneratedBadge,
  Badge,
  Button,
  Card,
  CardBody,
  LanguageChip,
} from "../components/ui";
import { ResponsiveImageSlot } from "../components/ui/ResponsiveImageSlot";
import { imageSlots } from "../content/site";
import { useDocumentMeta } from "../hooks/useDocumentMeta";
import { fetchLanguages } from "../lib/api";

const carouselSlots = [
  imageSlots["hero-doctor-patient-consult"],
  imageSlots["patient-voice-phone"],
  imageSlots["doctor-reviewing-tablet"],
  imageSlots["family-caregiver"],
  imageSlots["clinic-reception-india"],
];

export function LandingPage() {
  useDocumentMeta({
    title: "SunoCare AI — Multilingual Healthcare Communication Assistant",
    description:
      "SunoCare AI helps patients and doctors in India communicate clearly across language barriers without diagnosing or prescribing.",
  });

  const languagesQuery = useQuery({
    queryKey: ["public", "languages"],
    queryFn: fetchLanguages,
    staleTime: 5 * 60 * 1000,
  });

  const languages = languagesQuery.data ?? [];
  const totalLanguages = languages.length > 0 ? languages.length : null;
  const inDevLanguages = languages.filter((l) => l.status === "in_development");
  const plannedCount =
    languages.length > 0 ? languages.filter((l) => l.status === "planned").length : null;

  return (
    <PublicLayout>
      {/* Sunrise Hero */}
      <section className="relative overflow-hidden border-b border-ink-200/70 bg-sunrise-hero">
        <PageContainer className="py-12 sm:py-16 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6 space-y-6 animate-page-enter">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="info">Hackathon Prototype</Badge>
                <Badge variant="success">No patient login required</Badge>
              </div>

              <h1 className="font-display text-display font-extrabold tracking-tight text-ink-900 sm:text-4xl lg:text-[3rem] lg:leading-[1.12]">
                Speak in your{" "}
                <span className="font-serif italic font-semibold text-brand-700">
                  own language
                </span>
                . Be understood by your doctor.
              </h1>

              <p className="text-body text-ink-700 max-w-xl">
                SunoCare AI helps patients in India describe symptoms by voice, touch, or text—with
                no account or password—and gives doctors clear, verifiable summaries. SunoCare AI is
                a communication and documentation assistant and does not diagnose or prescribe.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link to="/start">
                  <Button
                    variant="primary"
                    size="lg"
                    className="rounded-full px-6"
                    rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
                  >
                    Describe your problem
                  </Button>
                </Link>
                <Link to="/track">
                  <Button variant="secondary" size="lg" className="rounded-full">
                    Check a reply
                  </Button>
                </Link>
                <Link
                  to="/how-it-works"
                  className="inline-flex min-h-[44px] items-center px-2 text-small font-semibold text-brand-700 hover:underline"
                >
                  See how it works
                </Link>
              </div>
            </div>

            {/* Home hero artwork and floating language chips */}
            <div className="lg:col-span-6 relative">
              <figure className="role-chooser-card relative mx-auto max-w-md overflow-hidden rounded-3xl border border-white/80 bg-teal-deep shadow-xl">
                <img
                  src="/images/auth-hero.jpg"
                  alt="Indian doctor listening to a patient, with multilingual communication symbols"
                  width={829}
                  height={1244}
                  className="aspect-[2/3] w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-slate-950/25 via-transparent to-slate-950/65" aria-hidden="true" />
                <div className="absolute left-4 right-4 top-4 flex flex-wrap gap-2 sm:left-6 sm:right-6 sm:top-6">
                  <LanguageChip nativeName="मराठी" englishName="Marathi" />
                  <LanguageChip nativeName="हिन्दी" englishName="Hindi" />
                  <LanguageChip nativeName="English" englishName="English" />
                  <Badge variant="neutral">தமிழ் · Coming soon</Badge>
                  <Badge variant="neutral">বাংলা · Coming soon</Badge>
                  <Badge variant="neutral">తెలుగు · Coming soon</Badge>
                  <Badge variant="neutral">Sign language · Coming soon</Badge>
                </div>
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-3 sm:bottom-6 sm:left-6 sm:right-6">
                  <div className="rounded-2xl border border-white/70 bg-white/90 p-3 shadow-lg backdrop-blur-md sm:p-4">
                    <p className="text-small font-bold text-ink-900">Original words preserved</p>
                    <p className="mt-1 text-caption text-ink-700">A doctor reviews what you choose to share.</p>
                    <p className="mt-2 text-[11px] font-medium text-ink-500">Illustration, not real patient data.</p>
                  </div>
                  <OrbVisual className="h-24 w-24 shrink-0 rounded-full border border-white/70 bg-white/25 shadow-lg sm:h-32 sm:w-32" />
                </div>
              </figure>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* Safeguards Trust Strip */}
      <section
        aria-label="Core healthcare safeguards"
        className="border-b border-ink-200/70 bg-white/90"
      >
        <PageContainer className="py-5">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="flex items-center gap-2.5 text-small font-medium text-ink-800">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Never diagnoses or prescribes</span>
            </div>
            <div className="flex items-center gap-2.5 text-small font-medium text-ink-800">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                <MessageSquareQuote className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Original words preserved</span>
            </div>
            <div className="flex items-center gap-2.5 text-small font-medium text-ink-800">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600">
                <UserCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Patient confirms first</span>
            </div>
            <div className="flex items-center gap-2.5 text-small font-medium text-ink-800">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-50 text-accent-600">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Doctor reviews &amp; corrects</span>
            </div>
          </div>
        </PageContainer>
      </section>

      {/* Horizontal Scroll-Snap Photo Carousel */}
      <PageContainer className="py-12 sm:py-16 space-y-16">
        <Section
          title="Built for clinics across India"
          description="Designed for patients, family caregivers, and busy clinicians."
        >
          <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
            {carouselSlots.map((slot) => (
              <div key={slot.id} className="w-72 sm:w-80 shrink-0 snap-start">
                <ResponsiveImageSlot slot={slot} />
              </div>
            ))}
          </div>
        </Section>
      </PageContainer>

      {/* Deep Teal Animated How-It-Works Section */}
      <section className="bg-teal-deep py-14 sm:py-20 text-white">
        <PageContainer className="space-y-10">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2 max-w-xl">
              <p className="text-caption font-semibold uppercase tracking-wider text-teal-200">
                How it works
              </p>
              <h2 className="font-display text-h1 font-bold text-white">
                Four transparent steps from spoken symptoms to doctor reply
              </h2>
            </div>
            <Link to="/how-it-works">
              <Button variant="secondary" size="sm">
                Full walkthrough
              </Button>
            </Link>
          </div>

          <div className="relative grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                step: "1",
                title: "Patient speaks or taps",
                desc: "Choose your language, speak or tap body areas and symptoms.",
                icon: Mic,
              },
              {
                step: "2",
                title: "AI transcribes & translates",
                desc: "Original words stay untouched; AI translation is clearly labelled.",
                icon: Languages,
              },
              {
                step: "3",
                title: "Patient confirms",
                desc: "Review everything and receive an 8-character code to check replies.",
                icon: CheckCircle2,
              },
              {
                step: "4",
                title: "Doctor reviews & replies",
                desc: "Clinician reads the structured summary and sends a translated reply.",
                icon: Stethoscope,
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.step}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.35, delay: idx * 0.08 }}
                  className="rounded-2xl border border-white/15 bg-white/10 p-6 backdrop-blur-sm space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-teal-100">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-display text-h3 font-bold text-teal-200">
                      0{item.step}
                    </span>
                  </div>
                  <h3 className="font-display text-h4 font-bold text-white">{item.title}</h3>
                  <p className="text-small text-teal-100/90">{item.desc}</p>
                </motion.div>
              );
            })}
          </div>
        </PageContainer>
      </section>

      {/* Bold Blue Guest CTA Band */}
      <section className="bg-[#1D4ED8] py-12 text-white">
        <PageContainer className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
          <div className="space-y-2 max-w-2xl">
            <h2 className="font-display text-h1 font-extrabold text-white">
              No account. No password. Just speak.
            </h2>
            <p className="text-body text-blue-100">
              Start describing your symptoms right away and save your 8-character code to read your
              doctor&apos;s reply later.
            </p>
          </div>
          <Link to="/start">
            <Button
              variant="secondary"
              size="lg"
              className="rounded-full px-6"
              rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            >
              Start now
            </Button>
          </Link>
        </PageContainer>
      </section>

      <PageContainer className="py-12 sm:py-16 space-y-16">
        {/* 3D-Tilt Feature Cards */}
        <Section
          title="Explore SunoCare AI"
          description="Designed around patient clarity, clinician control, and strict safety rules."
        >
          <div className="grid gap-6 md:grid-cols-3">
            {[
              {
                title: "For patients",
                desc: "Speak in your preferred language, tap where it hurts, and read doctor replies with your access code.",
                to: "/for-patients",
                cta: "Learn more",
                icon: Users,
              },
              {
                title: "For doctors",
                desc: "Inspect original statements, labelled AI translations, and structured intake summaries.",
                to: "/for-doctors",
                cta: "Learn more",
                icon: Stethoscope,
              },
              {
                title: "Safety & trust",
                desc: "Never diagnoses, never guesses unstated facts, and deletes guest data after 72 hours.",
                to: "/safety",
                cta: "Read safeguards",
                icon: ShieldCheck,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Card
                  key={card.title}
                  interactive
                  className="h-full transition-transform duration-200 hover:-translate-y-1.5 hover:shadow-xl"
                >
                  <CardBody className="flex h-full flex-col justify-between gap-4">
                    <div className="space-y-2">
                      <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="font-display text-h4 font-bold text-ink-900">{card.title}</h3>
                      <p className="text-small text-ink-600">{card.desc}</p>
                    </div>
                    <Link
                      to={card.to}
                      className="inline-flex items-center gap-1.5 text-small font-semibold text-brand-700 hover:underline"
                    >
                      <span>{card.cta}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  </CardBody>
                </Card>
              );
            })}
          </div>
        </Section>

        {/* Doctor View Illustration */}
        <Section
          title="Built for clinician review"
          description="Original patient words alongside clearly labelled AI translations."
        >
          <Card className="overflow-hidden border-ink-200 shadow-md">
            <CardBody className="space-y-4 p-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-ink-200 bg-ink-50/70 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-caption font-semibold uppercase text-ink-600">
                      Original statement (मराठी)
                    </span>
                    <Badge variant="neutral">Preserved</Badge>
                  </div>
                  <p className="text-body font-medium text-ink-900">
                    &ldquo;मला दोन दिवसांपासून डोकेदुखी आणि ताप आहे.&rdquo;
                  </p>
                </div>
                <div className="rounded-xl border border-info-200 bg-info-50/50 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-caption font-semibold uppercase text-info-800">
                      English summary
                    </span>
                    <AIGeneratedBadge />
                  </div>
                  <p className="text-body text-ink-900">
                    &ldquo;I have had a headache and fever for two days.&rdquo;
                  </p>
                </div>
              </div>
              <p className="text-caption text-ink-500 text-center">
                Illustration, not real patient data.
              </p>
            </CardBody>
          </Card>
        </Section>

        {/* Live Languages Marquee */}
        <Section
          title="Languages"
          description="Live status from our backend language registry."
          action={
            <Link to="/languages">
              <Button variant="secondary" size="sm">
                View all languages
              </Button>
            </Link>
          }
        >
          <Card className="overflow-hidden">
            <CardBody className="space-y-4">
              {totalLanguages !== null ? (
                <p className="text-body font-medium text-ink-900">
                  Tracking <span className="font-bold">{totalLanguages}</span> languages:{" "}
                  <span className="font-semibold text-brand-700">
                    {inDevLanguages.length} in development
                  </span>{" "}
                  and <span className="font-semibold text-ink-700">{plannedCount} planned</span>.
                </p>
              ) : (
                <p className="text-body text-ink-700">
                  Marathi, Hindi, and English are in development; other scheduled Indian languages
                  are planned.
                </p>
              )}

              <div className="overflow-hidden py-1">
                <div className="flex w-max gap-3 animate-marquee">
                  {(languages.length > 0
                    ? languages
                    : [
                        {
                          code: "mr-IN",
                          native_name: "मराठी",
                          english_name: "Marathi",
                          status: "in_development" as const,
                        },
                        {
                          code: "hi-IN",
                          native_name: "हिन्दी",
                          english_name: "Hindi",
                          status: "in_development" as const,
                        },
                        {
                          code: "en-IN",
                          native_name: "English",
                          english_name: "English",
                          status: "in_development" as const,
                        },
                      ]
                  ).map((lang) => (
                    <div
                      key={lang.code}
                      className="inline-flex items-center gap-2 rounded-full border border-ink-200 bg-white px-3 py-1.5 shadow-xs"
                    >
                      <span className="text-small font-semibold text-ink-900">
                        {lang.native_name}
                      </span>
                      <span className="text-caption text-ink-500">{lang.english_name}</span>
                      <Badge variant={lang.status === "in_development" ? "info" : "neutral"}>
                        {lang.status === "in_development" ? "In development" : "Planned"}
                      </Badge>
                    </div>
                  ))}
                </div>
              </div>
            </CardBody>
          </Card>
        </Section>
      </PageContainer>
    </PublicLayout>
  );
}
