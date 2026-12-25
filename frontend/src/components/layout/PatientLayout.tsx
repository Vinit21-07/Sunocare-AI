import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { PhoneCall } from "lucide-react";
import {
  getPatientLanguageDirection,
  getPatientLanguageName,
  getPatientStrings,
  normalizePatientLanguage,
  patientLanguageOptions,
  type PatientLanguage,
} from "../../content/patientLanguage";

export function PatientLayout({
  language,
  onLanguageChange,
  showLanguageControl = true,
  children,
}: {
  language: string;
  onLanguageChange: (language: PatientLanguage) => void;
  showLanguageControl?: boolean;
  children: ReactNode;
}) {
  const resolvedLanguage = normalizePatientLanguage(language);
  const text = getPatientStrings(resolvedLanguage);
  const { pathname } = useLocation();
  const homePath = pathname === "/start" ? "/start" : pathname === "/track" ? "/track" : "/patient";

  useEffect(() => {
    const root = document.documentElement;
    const previousLanguage = root.lang;
    const previousDirection = root.dir;
    const previousScript = root.dataset.patientScript;
    root.lang = resolvedLanguage;
    root.dir = getPatientLanguageDirection(resolvedLanguage);
    root.dataset.patientScript = patientLanguageOptions.find((item) => item.code === resolvedLanguage)?.script ?? "Latin";
    return () => {
      root.lang = previousLanguage || "en";
      root.dir = previousDirection || "ltr";
      if (previousScript) root.dataset.patientScript = previousScript;
      else delete root.dataset.patientScript;
    };
  }, [resolvedLanguage]);

  return (
    <div dir={getPatientLanguageDirection(resolvedLanguage)} className="patient-interface min-h-screen bg-page-mesh text-ink-900">
      <a
        href="#patient-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:font-semibold focus:text-white"
      >
        {text.layout.skipToMain}
      </a>
      <div className="bg-ink-900 text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2 sm:px-6">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <PhoneCall className="h-4 w-4 shrink-0" aria-hidden="true" />
            <a href="tel:112" className="underline">{text.layout.emergency}</a>
          </div>
          {showLanguageControl && (
            <label className="flex items-center gap-2 text-sm font-medium">
              <span>{text.layout.changeLanguage}</span>
              <select
                aria-label={text.layout.languageAria}
                dir={getPatientLanguageDirection(resolvedLanguage)}
                value={resolvedLanguage}
                onChange={(event) => onLanguageChange(normalizePatientLanguage(event.target.value))}
                className="min-h-10 max-w-[min(58vw,22rem)] rounded-lg border border-white/40 bg-ink-800 px-2 text-white"
              >
                {patientLanguageOptions.map((option) => (
                  <option key={option.code} value={option.code} className="bg-white text-ink-900" dir={option.rtl ? "rtl" : "ltr"}>
                    {getPatientLanguageName(option.code, resolvedLanguage)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
      <header className="border-b border-ink-200 bg-white/90">
        <div className="mx-auto flex min-h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link to={homePath} className="font-display text-lg font-bold text-ink-900">SunoCare AI</Link>
          <Link to="/doctor/login" className="text-sm font-semibold text-brand-700 underline">
            {text.layout.forDoctors}
          </Link>
        </div>
      </header>
      <main id="patient-main" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        {children}
      </main>
      <footer className="border-t border-ink-200 bg-white px-4 py-4 text-center text-sm text-ink-600">
        {text.layout.safety}
      </footer>
    </div>
  );
}