import { useState } from "react";
import {
  Activity,
  Bell,
  Calendar,
  Check,
  Inbox,
  Mic,
  Plus,
  Send,
  ShieldCheck,
} from "lucide-react";
import { PageContainer, Section } from "../components/layout";
import {
  AIGeneratedBadge,
  Alert,
  Avatar,
  Badge,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  EmptyState,
  ErrorState,
  Input,
  LanguageChip,
  Modal,
  Select,
  Skeleton,
  Spinner,
  StatCard,
  Tabs,
  Textarea,
  useToast,
} from "../components/ui";

const brandSwatches = [
  { name: "brand-50", cls: "bg-brand-50 text-ink-900" },
  { name: "brand-100", cls: "bg-brand-100 text-ink-900" },
  { name: "brand-200", cls: "bg-brand-200 text-ink-900" },
  { name: "brand-300", cls: "bg-brand-300 text-ink-900" },
  { name: "brand-400", cls: "bg-brand-400 text-ink-900" },
  { name: "brand-500", cls: "bg-brand-500 text-white" },
  { name: "brand-600", cls: "bg-brand-600 text-white" },
  { name: "brand-700", cls: "bg-brand-700 text-white" },
  { name: "brand-800", cls: "bg-brand-800 text-white" },
  { name: "brand-900", cls: "bg-brand-900 text-white" },
];

const inkSwatches = [
  { name: "ink-50", cls: "bg-ink-50 text-ink-900" },
  { name: "ink-100", cls: "bg-ink-100 text-ink-900" },
  { name: "ink-200", cls: "bg-ink-200 text-ink-900" },
  { name: "ink-300", cls: "bg-ink-300 text-ink-900" },
  { name: "ink-400", cls: "bg-ink-400 text-ink-900" },
  { name: "ink-500", cls: "bg-ink-500 text-white" },
  { name: "ink-600", cls: "bg-ink-600 text-white" },
  { name: "ink-700", cls: "bg-ink-700 text-white" },
  { name: "ink-800", cls: "bg-ink-800 text-white" },
  { name: "ink-900", cls: "bg-ink-900 text-white" },
];

const semanticSwatches = [
  { name: "success-600", cls: "bg-success-600 text-white" },
  { name: "success-50", cls: "bg-success-50 text-success-800 border border-success-200" },
  { name: "warning-600", cls: "bg-warning-600 text-white" },
  { name: "warning-50", cls: "bg-warning-50 text-warning-800 border border-warning-200" },
  { name: "danger-600", cls: "bg-danger-600 text-white" },
  { name: "danger-50", cls: "bg-danger-50 text-danger-800 border border-danger-200" },
  { name: "info-600", cls: "bg-info-600 text-white" },
  { name: "info-50", cls: "bg-info-50 text-info-800 border border-info-200" },
];

export function DesignSystemPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [showDismissibleAlert, setShowDismissibleAlert] = useState(true);
  const { toast } = useToast();

  return (
    <PageContainer className="space-y-12">
      <div className="rounded-2xl border border-brand-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="info">Developer Reference Only</Badge>
          <Badge variant="neutral">Not a Product Screen</Badge>
        </div>
        <h1 className="mt-3 font-display text-display font-extrabold tracking-tight text-ink-900">
          SunoCare AI Design System
        </h1>
        <p className="mt-2 max-w-2xl text-body text-ink-600">
          Visual token reference and interactive component gallery for SunoCare AI. All
          components follow WCAG AA contrast, keyboard accessibility, and healthcare
          transparency rules.
        </p>
      </div>

      <Section
        title="Colour Tokens"
        description="Medical blue brand scale, neutral slate ink scale, and semantic status colours."
      >
        <Card>
          <CardBody className="space-y-6">
            <div>
              <h3 className="mb-3 text-small font-semibold text-ink-700">Brand Scale</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-10">
                {brandSwatches.map((swatch) => (
                  <div
                    key={swatch.name}
                    className={`rounded-lg p-3 text-caption font-medium shadow-xs ${swatch.cls}`}
                  >
                    {swatch.name}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-3 text-small font-semibold text-ink-700">Ink Scale</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-10">
                {inkSwatches.map((swatch) => (
                  <div
                    key={swatch.name}
                    className={`rounded-lg p-3 text-caption font-medium shadow-xs ${swatch.cls}`}
                  >
                    {swatch.name}
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-3 text-small font-semibold text-ink-700">Semantic Colours</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                {semanticSwatches.map((swatch) => (
                  <div
                    key={swatch.name}
                    className={`rounded-lg p-3 text-caption font-medium shadow-xs ${swatch.cls}`}
                  >
                    {swatch.name}
                  </div>
                ))}
              </div>
            </div>
          </CardBody>
        </Card>
      </Section>

      <Section
        title="Typography & Devanagari Rendering"
        description="Self-hosted Inter for Latin text and Noto Sans Devanagari for Marathi and Hindi."
      >
        <Card>
          <CardBody className="space-y-4">
            <div className="space-y-2 border-b border-ink-100 pb-4">
              <p className="text-display font-bold text-ink-900">Display — 36px / 1.25</p>
              <p className="text-h1 font-bold text-ink-900">Heading 1 — 30px / 1.3</p>
              <p className="text-h2 font-semibold text-ink-900">Heading 2 — 24px / 1.35</p>
              <p className="text-h3 font-semibold text-ink-900">Heading 3 — 20px / 1.4</p>
              <p className="text-h4 font-semibold text-ink-900">Heading 4 — 18px / 1.45</p>
              <p className="text-body text-ink-700">
                Body — 16px / 1.6. Calm, legible clinical documentation copy.
              </p>
              <p className="text-small text-ink-600">
                Small — 14px / 1.55. Secondary descriptions and metadata.
              </p>
              <p className="text-caption text-ink-500">
                Caption — 12px / 1.5. Helper hints and timestamps.
              </p>
            </div>

            <div className="rounded-xl border border-brand-100 bg-brand-50/50 p-4">
              <p className="text-caption font-semibold uppercase tracking-wider text-brand-700">
                Marathi (Devanagari) Sample
              </p>
              <p className="mt-1.5 text-h4 font-medium text-ink-900">
                मला गेल्या तीन दिवसांपासून ताप आणि खोकला आहे.
              </p>
              <p className="mt-1 text-small text-ink-600">
                Verified line-height ensures matras and conjuncts render cleanly without clipping.
              </p>
            </div>
          </CardBody>
        </Card>
      </Section>

      <Section
        title="Buttons"
        description="Variants, sizes (minimum 44px touch target on md/lg), loading, disabled, and icon support."
      >
        <Card>
          <CardBody className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="primary" leftIcon={<Mic className="h-4 w-4" />}>
                Primary
              </Button>
              <Button variant="secondary" leftIcon={<Calendar className="h-4 w-4" />}>
                Secondary
              </Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="danger">Danger</Button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">Small</Button>
              <Button size="md">Medium (44px)</Button>
              <Button size="lg" rightIcon={<Send className="h-4 w-4" />}>
                Large (48px)
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button loading>Loading</Button>
              <Button disabled>Disabled</Button>
              <Button variant="secondary" disabled>
                Secondary Disabled
              </Button>
            </div>
          </CardBody>
        </Card>
      </Section>

      <Section
        title="Form Controls"
        description="Input, Textarea, and Select with accessible labels, hints, error states, and disabled states."
      >
        <Card>
          <CardBody className="grid gap-6 md:grid-cols-2">
            <Input
              label="Patient Full Name"
              placeholder="e.g., Aarav Kulkarni"
              hint="As stated on your clinic registration."
            />
            <Input
              label="Phone Number"
              defaultValue="123"
              error="Enter a valid 10-digit mobile number."
            />
            <Select
              label="Preferred Language"
              placeholder="Choose a language"
              defaultValue=""
              options={[
                { value: "mr", label: "मराठी · Marathi" },
                { value: "hi", label: "हिन्दी · Hindi" },
                { value: "en", label: "English" },
              ]}
              hint="Used for voice intake and doctor replies."
            />
            <Input label="Disabled Field" defaultValue="Read-only value" disabled />
            <div className="md:col-span-2">
              <Textarea
                label="Additional Notes"
                placeholder="Describe symptoms in your own words..."
                hint="Your original statement is always preserved verbatim."
              />
            </div>
          </CardBody>
        </Card>
      </Section>

      <Section
        title="Cards, StatCards, Badges, Avatars & Healthcare Labels"
        description="Structured containers, clinical safeguards badges, and multilingual chips."
      >
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Consultations Today"
            value={12}
            trend="+3 from yesterday"
            trendTone="positive"
            icon={<Activity className="h-5 w-5" />}
          />
          <StatCard
            label="Pending Confirmations"
            value={4}
            trend="Awaiting patient review"
            trendTone="neutral"
            icon={<ShieldCheck className="h-5 w-5" />}
          />
          <StatCard
            label="Flagged Contradictions"
            value={1}
            trend="Needs doctor check"
            trendTone="negative"
            icon={<Bell className="h-5 w-5" />}
          />
        </div>

        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-h4 font-semibold text-ink-900">
              Badges, Language Chips & Avatars
            </h3>
            <AIGeneratedBadge />
          </CardHeader>
          <CardBody className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="neutral">Neutral</Badge>
              <Badge variant="info">Info</Badge>
              <Badge variant="success">Confirmed</Badge>
              <Badge variant="warning">Needs Review</Badge>
              <Badge variant="danger">Contradiction Flagged</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <LanguageChip nativeName="मराठी" englishName="Marathi" />
              <LanguageChip nativeName="हिन्दी" englishName="Hindi" />
              <LanguageChip nativeName="English" englishName="English" />
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Avatar name="Dr. Priya Deshmukh" size="sm" />
              <Avatar name="Aarav Kulkarni" size="md" />
              <Avatar name="SunoCare" size="lg" />
            </div>
          </CardBody>
          <CardFooter className="flex items-center justify-between">
            <span className="text-caption text-ink-500">
              Hover or focus &ldquo;AI-generated&rdquo; to view its verification tooltip.
            </span>
            <Button size="sm" variant="secondary" leftIcon={<Check className="h-4 w-4" />}>
              Card Action
            </Button>
          </CardFooter>
        </Card>
      </Section>

      <Section title="Alerts" description="Inline status banners with optional dismiss action.">
        <div className="space-y-3">
          {showDismissibleAlert && (
            <Alert
              variant="info"
              title="Documentation Assistant"
              onDismiss={() => setShowDismissibleAlert(false)}
            >
              SunoCare AI assists communication and does not diagnose or prescribe medication.
            </Alert>
          )}
          <Alert variant="success" title="Confirmed">
            Patient confirmed the extracted symptom summary.
          </Alert>
          <Alert variant="warning" title="AI not configured">
            Running in fallback mode because AI_PROVIDER is set to &ldquo;none&rdquo;.
          </Alert>
          <Alert variant="danger" title="Upload failed">
            Audio file exceeded the allowed size limit.
          </Alert>
        </div>
      </Section>

      <Section
        title="Tabs, Loaders, Empty & Error States"
        description="Keyboard-navigable tabs (ArrowLeft / ArrowRight / Home / End), loaders, and fallback states."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardBody>
              <Tabs
                ariaLabel="Design system demo tabs"
                items={[
                  {
                    id: "original",
                    label: "Original Statement",
                    content: (
                      <p className="text-small text-ink-700">
                        मराठी मूळ मजकूर: मला दोन दिवसांपासून डोकेदुखी आहे.
                      </p>
                    ),
                  },
                  {
                    id: "translation",
                    label: "AI Translation",
                    content: (
                      <div className="space-y-2">
                        <AIGeneratedBadge />
                        <p className="text-small text-ink-700">
                          Patient reports headache for the past two days.
                        </p>
                      </div>
                    ),
                  },
                  {
                    id: "disabled",
                    label: "Disabled Tab",
                    disabled: true,
                    content: <p>Disabled</p>,
                  },
                ]}
              />
            </CardBody>
          </Card>

          <Card>
            <CardBody className="space-y-4">
              <div className="flex items-center gap-4">
                <Spinner size="sm" />
                <Spinner size="md" />
                <Spinner size="lg" />
                <span className="text-small text-ink-600">Loading indicators</span>
              </div>
              <div className="space-y-2">
                <Skeleton className="w-2/3" />
                <Skeleton className="w-full" />
                <Skeleton variant="rectangular" className="h-16" />
              </div>
            </CardBody>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <EmptyState
            icon={<Inbox className="h-6 w-6" />}
            title="No consultations yet"
            description="Start a new multilingual intake session to record and review patient symptoms."
            action={
              <Button variant="primary" size="sm" leftIcon={<Plus className="h-4 w-4" />}>
                New Consultation
              </Button>
            }
          />
          <ErrorState
            title="Could not load summary"
            message="The backend service did not respond in time. Please try again."
            onRetry={() =>
              toast({
                title: "Retry triggered",
                description: "Re-fetching consultation data.",
                variant: "info",
              })
            }
          />
        </div>
      </Section>

      <Section
        title="Interactive Modal & Toast Demos"
        description="Click the buttons below to test focus-trapped Modal and live-announced Toast notifications."
      >
        <Card>
          <CardBody className="flex flex-wrap items-center gap-3">
            <Button variant="primary" onClick={() => setModalOpen(true)}>
              Open Demo Modal
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                toast({
                  title: "Report confirmed",
                  description: "Patient confirmation has been recorded.",
                  variant: "success",
                })
              }
            >
              Show Success Toast
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                toast({
                  title: "Missing duration",
                  description: "Marked as 'not stated' per safety rules.",
                  variant: "warning",
                })
              }
            >
              Show Warning Toast
            </Button>
          </CardBody>
        </Card>
      </Section>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Confirm Symptom Summary"
        description="Press Escape or click outside to close. Focus returns to the trigger button."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setModalOpen(false);
                toast({
                  title: "Confirmed",
                  description: "Summary saved.",
                  variant: "success",
                });
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-small text-ink-700">
          Please verify that your original statement and AI-generated summary match what you
          shared before sending it to the doctor.
        </p>
      </Modal>
    </PageContainer>
  );
}
