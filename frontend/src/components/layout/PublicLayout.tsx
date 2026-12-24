import { type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { ChevronDown, ChevronRight, Contrast, Menu, PhoneCall, Stethoscope, X } from "lucide-react";
import { siteConfig } from "../../content/site";
import { useAuth } from "../../features/auth/AuthContext";
import { clearSavedRole, setSavedRole } from "../../lib/roleStorage";
import { Button, Modal } from "../ui";
import { PageContainer } from "./PageContainer";

interface NavLinkItem {
  label: string;
  to: string;
}

export const publicNavLinks: NavLinkItem[] = [
  { label: "Home", to: "/home" },
  { label: "How it works", to: "/how-it-works" },
  { label: "Languages", to: "/languages" },
  { label: "Safety", to: "/safety" },
  { label: "FAQ", to: "/faq" },
];

export interface PublicLayoutProps {
  breadcrumbLabel?: string;
  children: ReactNode;
}

export function PublicLayout({ breadcrumbLabel, children }: PublicLayoutProps) {
  const { user, isLoading, logout, logoutAll } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [doctorMenuOpen, setDoctorMenuOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [confirmPatientSwitch, setConfirmPatientSwitch] = useState(false);
  const [textSize, setTextSize] = useState<"base" | "lg" | "xl">(() => {
    if (typeof window === "undefined") return "base";
    const saved = window.localStorage.getItem("sunocare_text_size");
    return saved === "lg" || saved === "xl" ? saved : "base";
  });
  const [highContrast, setHighContrast] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("sunocare_high_contrast") === "true";
  });
  const navRef = useRef<HTMLDivElement>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement>(null);
  const mobileCloseBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const sizeMap = { base: "16px", lg: "18px", xl: "20px" };
    document.documentElement.style.fontSize = sizeMap[textSize];
    window.localStorage.setItem("sunocare_text_size", textSize);
  }, [textSize]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.classList.toggle("high-contrast", highContrast);
    window.localStorage.setItem("sunocare_high_contrast", String(highContrast));
  }, [highContrast]);

  // Scroll to top and move focus to main heading on route change
  useEffect(() => {
    setDoctorMenuOpen(false);
    setMobileOpen(false);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
    const h1 = document.querySelector<HTMLElement>("main h1");
    if (h1) {
      h1.setAttribute("tabindex", "-1");
      h1.focus({ preventScroll: true });
    }
  }, [location.pathname]);

  // Close desktop dropdown on outside click or Escape
  useEffect(() => {
    if (!doctorMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setDoctorMenuOpen(false);
      }
    };
    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") setDoctorMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [doctorMenuOpen]);

  const handlePatientPill = () => {
    if (isLoading) return;
    if (user?.role === "doctor") {
      setConfirmPatientSwitch(true);
      return;
    }
    setSavedRole("patient");
    navigate("/patient");
  };

  const confirmSwitchToPatient = async () => {
    setConfirmPatientSwitch(false);
    try {
      await logout();
      setSavedRole("patient");
      navigate("/patient");
    } catch {
      setConfirmPatientSwitch(true);
    }
  };

  const handleDoctorPill = () => {
    setSavedRole("doctor");
    navigate(user?.role === "doctor" ? "/doctor" : "/doctor/login");
  };

  const handleSwitchRole = async () => {
    clearSavedRole();
    if (user) {
      await logout().catch(() => {});
    }
    navigate("/", { replace: true });
  };

  // Mobile drawer scroll lock + focus management
  useEffect(() => {
    if (!mobileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    mobileCloseBtnRef.current?.focus();

    const handleKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileOpen(false);
        mobileMenuBtnRef.current?.focus();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [mobileOpen]);

  return (
    <div className="min-h-screen flex flex-col bg-page-mesh text-ink-900 overflow-x-hidden">
      <a
        href="#public-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-small focus:font-semibold focus:text-white focus:shadow-md"
      >
        Skip to main content
      </a>

      {/* Top navy utility bar */}
      <div className="bg-ink-900 text-white text-caption">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-amber-300">
            <PhoneCall className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Emergency? Call 112 now.</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1" role="group" aria-label="Text size">
              <button
                type="button"
                onClick={() => setTextSize("base")}
                aria-pressed={textSize === "base"}
                className={clsx(
                  "rounded px-1.5 py-0.5 text-caption font-semibold cursor-pointer",
                  textSize === "base" ? "bg-white text-ink-900" : "text-ink-200 hover:text-white"
                )}
              >
                A
              </button>
              <button
                type="button"
                onClick={() => setTextSize("lg")}
                aria-pressed={textSize === "lg"}
                className={clsx(
                  "rounded px-1.5 py-0.5 text-caption font-semibold cursor-pointer",
                  textSize === "lg" ? "bg-white text-ink-900" : "text-ink-200 hover:text-white"
                )}
              >
                A+
              </button>
              <button
                type="button"
                onClick={() => setTextSize("xl")}
                aria-pressed={textSize === "xl"}
                className={clsx(
                  "rounded px-1.5 py-0.5 text-caption font-semibold cursor-pointer",
                  textSize === "xl" ? "bg-white text-ink-900" : "text-ink-200 hover:text-white"
                )}
              >
                A++
              </button>
            </div>
            <button
              type="button"
              onClick={() => setHighContrast((prev) => !prev)}
              aria-pressed={highContrast}
              className={clsx(
                "inline-flex items-center gap-1 rounded px-2 py-0.5 text-caption font-medium cursor-pointer",
                highContrast ? "bg-white text-ink-900" : "text-ink-200 hover:text-white"
              )}
            >
              <Contrast className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Contrast</span>
            </button>
            <Link to="/for-doctors" className="text-ink-200 hover:text-white hover:underline">
              For doctors
            </Link>
          </div>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-ink-200/70 bg-white/85 backdrop-blur-md">
        <div
          ref={navRef}
          className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8"
        >
          <Link
            to="/home"
            className="inline-flex shrink-0 items-center gap-2.5 text-ink-900 hover:text-brand-700 transition-colors"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-accent-600 text-white shadow-sm">
              <Stethoscope className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="font-display text-h4 font-bold tracking-tight">SunoCare AI</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
            {publicNavLinks.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "inline-flex min-h-[44px] items-center rounded-lg px-3 py-2 text-small font-medium transition-colors",
                    active
                      ? "bg-brand-50 text-brand-700"
                      : "text-ink-700 hover:bg-ink-100 hover:text-ink-900"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden lg:flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              className="rounded-full px-4"
              disabled={isLoading}
              onClick={handlePatientPill}
            >
              I am a patient
            </Button>

            {user?.role === "doctor" ? (
              <div className="relative">
                <button
                  type="button"
                  aria-expanded={doctorMenuOpen}
                  aria-haspopup="true"
                  onClick={() => setDoctorMenuOpen((prev) => !prev)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3.5 py-1.5 text-small font-semibold text-ink-800 hover:bg-ink-50 cursor-pointer"
                >
                  <span>{user.full_name}</span>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </button>
                {doctorMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 rounded-2xl border border-ink-200 bg-white p-1.5 shadow-lg">
                    <Link
                      to="/doctor"
                      onClick={() => setDoctorMenuOpen(false)}
                      className="flex min-h-[40px] items-center rounded-xl px-3 py-2 text-small font-medium text-ink-700 hover:bg-ink-100"
                    >
                      Dashboard
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setDoctorMenuOpen(false);
                        void logout();
                      }}
                      className="flex w-full min-h-[40px] items-center rounded-xl px-3 py-2 text-left text-small font-medium text-ink-700 hover:bg-ink-100 cursor-pointer"
                    >
                      Sign out
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDoctorMenuOpen(false);
                        void logoutAll();
                      }}
                      className="flex w-full min-h-[40px] items-center rounded-xl px-3 py-2 text-left text-small font-medium text-danger-700 hover:bg-danger-50 cursor-pointer"
                    >
                      Sign out everywhere
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="rounded-full px-4"
                onClick={handleDoctorPill}
              >
                I am a doctor
              </Button>
            )}
          </div>

          <button
            ref={mobileMenuBtnRef}
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-drawer"
            aria-label="Open navigation menu"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-700 hover:bg-ink-100 lg:hidden cursor-pointer"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          id="public-mobile-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
          className="fixed inset-0 z-50 lg:hidden"
        >
          <div
            className="fixed inset-0 bg-ink-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <div className="fixed inset-y-0 right-0 flex w-80 max-w-[85vw] flex-col justify-between bg-white p-5 shadow-xl">
            <div className="space-y-5 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-ink-100 pb-3">
                <span className="font-display text-h4 font-bold text-ink-900">SunoCare AI</span>
                <button
                  ref={mobileCloseBtnRef}
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    mobileMenuBtnRef.current?.focus();
                  }}
                  aria-label="Close navigation menu"
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-600 hover:bg-ink-100 cursor-pointer"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              {publicNavLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={location.pathname === item.to ? "page" : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={clsx(
                    "flex min-h-[44px] items-center rounded-xl px-3 py-2 text-small font-medium",
                    location.pathname === item.to
                      ? "bg-brand-50 text-brand-700"
                      : "text-ink-700 hover:bg-ink-100"
                  )}
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <div className="border-t border-ink-100 pt-4 flex flex-col gap-2">
              <Button
                variant="primary"
                className="w-full rounded-full"
                disabled={isLoading}
                onClick={() => {
                  setMobileOpen(false);
                  handlePatientPill();
                }}
              >
                I am a patient
              </Button>
              <Button
                variant="secondary"
                className="w-full rounded-full"
                onClick={() => {
                  setMobileOpen(false);
                  handleDoctorPill();
                }}
              >
                {user?.role === "doctor" ? "Doctor dashboard" : "I am a doctor"}
              </Button>
              {user?.role === "doctor" && (
                <>
                  <Button
                    variant="ghost"
                    className="w-full"
                    onClick={() => {
                      setMobileOpen(false);
                      void logout();
                    }}
                  >
                    Sign out
                  </Button>
                  <Button
                    variant="ghost"
                    className="w-full text-danger-700"
                    onClick={() => {
                      setMobileOpen(false);
                      void logoutAll();
                    }}
                  >
                    Sign out everywhere
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {breadcrumbLabel && (
        <div className="border-b border-ink-200/60 bg-white/70">
          <PageContainer className="py-2.5">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-caption text-ink-500">
              <Link to="/" className="hover:text-brand-700">
                Home
              </Link>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-medium text-ink-800">{breadcrumbLabel}</span>
            </nav>
          </PageContainer>
        </div>
      )}

      <main id="public-main" className="flex-1">
        {children}
      </main>

      <footer className="border-t border-ink-200 bg-white">
        <PageContainer className="py-12">
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-2 lg:col-span-2">
              <p className="font-display text-h4 font-bold text-ink-900">{siteConfig.name}</p>
              <p className="text-small text-ink-600 max-w-md">{siteConfig.safetyDisclaimer}</p>
              <p className="text-caption text-ink-500">{siteConfig.prototypeNote}</p>
            </div>

            <div className="space-y-2">
              <p className="text-caption font-semibold uppercase tracking-wider text-ink-500">
                Product
              </p>
              <ul className="space-y-1.5 text-small text-ink-700">
                <li>
                  <Link to="/how-it-works" className="hover:text-brand-700 hover:underline">
                    How it works
                  </Link>
                </li>
                <li>
                  <Link to="/for-patients" className="hover:text-brand-700 hover:underline">
                    For patients
                  </Link>
                </li>
                <li>
                  <Link to="/for-doctors" className="hover:text-brand-700 hover:underline">
                    For doctors
                  </Link>
                </li>
                <li>
                  <Link to="/languages" className="hover:text-brand-700 hover:underline">
                    Languages
                  </Link>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <p className="text-caption font-semibold uppercase tracking-wider text-ink-500">
                Resources
              </p>
              <ul className="space-y-1.5 text-small text-ink-700">
                <li>
                  <Link to="/safety" className="hover:text-brand-700 hover:underline">
                    Safety
                  </Link>
                </li>
                <li>
                  <Link to="/roadmap" className="hover:text-brand-700 hover:underline">
                    Roadmap
                  </Link>
                </li>
                <li>
                  <Link to="/faq" className="hover:text-brand-700 hover:underline">
                    FAQ
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-brand-700 hover:underline">
                    About
                  </Link>
                </li>
                <li>
                  <Link to="/credits" className="hover:text-brand-700 hover:underline">
                    Credits
                  </Link>
                </li>
                <li className="pt-2 text-caption font-semibold uppercase tracking-wider text-ink-400">
                  Developer tools
                </li>
                <li>
                  <Link to="/patient/voice-check" className="hover:text-brand-700 hover:underline">
                    Voice check
                  </Link>
                </li>
                <li>
                  <Link to="/patient/translation-check" className="hover:text-brand-700 hover:underline">
                    Translation check
                  </Link>
                </li>
                <li>
                  <Link to="/status" className="hover:text-brand-700 hover:underline">
                    System status
                  </Link>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => void handleSwitchRole()}
                    className="text-ink-600 hover:text-brand-700 hover:underline cursor-pointer"
                  >
                    Switch role
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </PageContainer>
      </footer>

      <Modal
        open={confirmPatientSwitch}
        onClose={() => setConfirmPatientSwitch(false)}
        title="Switch to patient mode?"
      >
        <div className="space-y-4">
          <p className="text-body text-ink-700">You will be signed out as doctor on this browser.</p>
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setConfirmPatientSwitch(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void confirmSwitchToPatient()}>
              Sign out and continue
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
