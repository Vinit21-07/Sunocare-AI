import { type ReactNode, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import clsx from "clsx";
import { Menu, Stethoscope, X } from "lucide-react";

export interface NavbarLink {
  label: string;
  to: string;
}

export interface NavbarProps {
  links?: NavbarLink[];
  actions?: ReactNode;
  className?: string;
}

export function Navbar({ links = [], actions, className }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();

  return (
    <header
      className={clsx(
        "sticky top-0 z-40 border-b border-ink-200/80 bg-white/95 backdrop-blur-sm",
        className
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex items-center gap-2.5 text-ink-900 hover:text-brand-700 transition-colors"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600 text-white shadow-xs">
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="text-h4 font-bold tracking-tight">SunoCare AI</span>
        </Link>

        {links.length > 0 && (
          <nav aria-label="Main navigation" className="hidden md:flex items-center gap-1">
            {links.map((link) => {
              const isActive = location.pathname === link.to;
              return (
                <Link
                  key={link.to}
                  to={link.to}
                  className={clsx(
                    "rounded-lg px-3 py-2 text-small font-medium transition-colors duration-150",
                    isActive
                      ? "bg-brand-50 text-brand-700"
                      : "text-ink-600 hover:bg-ink-100 hover:text-ink-900"
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        )}

        <div className="hidden md:flex items-center gap-3">{actions}</div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-menu"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-700 hover:bg-ink-100 md:hidden cursor-pointer"
        >
          {mobileOpen ? (
            <X className="h-5 w-5" aria-hidden="true" />
          ) : (
            <Menu className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-menu"
          className="border-t border-ink-200 bg-white px-4 py-4 md:hidden"
        >
          {links.length > 0 && (
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {links.map((link) => {
                const isActive = location.pathname === link.to;
                return (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileOpen(false)}
                    className={clsx(
                      "rounded-lg px-3 py-2.5 text-small font-medium transition-colors",
                      isActive
                        ? "bg-brand-50 text-brand-700"
                        : "text-ink-700 hover:bg-ink-100"
                    )}
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          )}
          {actions && <div className="mt-3 pt-3 border-t border-ink-100">{actions}</div>}
        </div>
      )}
    </header>
  );
}
