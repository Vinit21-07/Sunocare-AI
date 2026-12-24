import { type ReactNode } from "react";
import { CheckCircle2, ShieldCheck, Stethoscope } from "lucide-react";
import { Link } from "react-router-dom";
import { Navbar, PageContainer } from "../layout";

export interface AuthSplitLayoutProps {
  navAction: ReactNode;
  children: ReactNode;
}

const safeguards = [
  "Communication & documentation assistant only — never diagnoses or prescribes",
  "Preserves the patient's original statement verbatim alongside AI translations",
  "Patients confirm details first; doctors can review and edit everything",
];

export function AuthSplitLayout({ navAction, children }: AuthSplitLayoutProps) {
  return (
    <div className="min-h-screen bg-page-mesh text-ink-900">
      <Navbar actions={navAction} />

      <PageContainer maxWidth="xl" className="py-8 sm:py-12">
        <div className="grid items-stretch gap-8 lg:grid-cols-12">
          {/* Left brand panel (desktop) + compact header (mobile) */}
          <div className="lg:col-span-5 flex flex-col justify-between rounded-3xl bg-gradient-to-br from-brand-700 via-brand-600 to-accent-600 p-6 text-white shadow-lg sm:p-8">
            <div className="space-y-4">
              <Link to="/" className="inline-flex items-center gap-2.5 text-white">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
                  <Stethoscope className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-display text-h4 font-bold tracking-tight">
                  SunoCare AI
                </span>
              </Link>

              <h2 className="font-display text-h2 font-bold leading-snug text-white">
                Clear, verified healthcare communication across languages
              </h2>
              <p className="hidden sm:block text-small text-brand-100">
                Built for patients and doctors in India with transparency and clinical safety at
                every step.
              </p>
            </div>

            <ul className="mt-6 hidden lg:space-y-3 lg:block text-small text-brand-50">
              {safeguards.map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent-100" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <div className="mt-6 hidden lg:flex items-center gap-2 border-t border-white/15 pt-4 text-caption text-brand-100">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Hackathon prototype · No diagnosis or prescribing</span>
            </div>
          </div>

          {/* Right form card */}
          <div className="lg:col-span-7 flex flex-col justify-center">{children}</div>
        </div>
      </PageContainer>
    </div>
  );
}
