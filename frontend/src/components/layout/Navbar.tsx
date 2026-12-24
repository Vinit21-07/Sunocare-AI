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

  const renderNavLink = (link: NavbarLink, mobile = false) => {
    const isAnchor = link.to.startsWith("#");
    const isActive = !isAnchor && location.pathname === link.to;
    const linkClass = clsx(
      mobile
        ? "rounded-lg px-3 py-2.5 text-small font-medium transition-colors"
        : "rounded-lg px-3 py-2 text-small font-medium transition-colors duration-150",
      isActive
        ? "bg-brand-50 text-brand-700"
        : mobile
          ? "text-ink-700 hover:bg-ink-100"
          : "text-ink-600 hover:bg-ink-100 hover:text-ink-900"
    );

    if (isAnchor) {
      return (
        <a
          key={link.to}
          href={link.to}
          onClick={() => {
            if (mobile) setMobileOpen(false);
          }}
          className={linkClass}
        >
          {link.label}
        </a>
      );
    }

    return (
      <Link
        key={link.to}
        to={link.to}
        onClick={() => {
          if (mobile) setMobileOpen(false);
        }}
        className={linkClass}
      >
        {link.label}
      </Link>
    );
  };

  return (
    <header
      className={clsx(
        "sticky top-0 z-40 border-b border-ink-200/70 bg-white/80 backdrop-blur-md",
        className
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          to="/"
          className="inline-flex shrink-0 items-center gap-2.5 text-ink-900 hover:text-brand-700 transition-colors"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-accent-600 text-white shadow-sm">
            <Stethoscope className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="font-display text-h4 font-bold tracking-tight">SunoCare AI</span>
        </Link>

        {links.length > 0 && (
          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-1">
            {links.map((link) => renderNavLink(link, false))}
          </nav>
        )}

        <div className="hidden lg:flex shrink-0 items-center gap-2.5">{actions}</div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-menu"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-700 hover:bg-ink-100 lg:hidden cursor-pointer"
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
          className="border-t border-ink-200 bg-white px-4 py-4 lg:hidden"
        >
          {links.length > 0 && (
            <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
              {links.map((link) => renderNavLink(link, true))}
            </nav>
          )}
          {actions && (
            <div className="mt-3 flex flex-wrap gap-2 border-t border-ink-100 pt-3">
              {actions}
            </div>
          )}
        </div>
      )}
    </header>
  );
}
