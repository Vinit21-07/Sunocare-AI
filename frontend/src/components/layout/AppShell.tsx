import { type ComponentType, type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import clsx from "clsx";
import { LogOut, Menu, Stethoscope, X } from "lucide-react";
import { Avatar, Button } from "../ui";

export interface AppShellNavItem {
  label: string;
  to: string;
  icon: ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;
}

export interface AppShellProps {
  pageTitle: string;
  navItems: AppShellNavItem[];
  userName: string;
  userRole: string;
  onSignOut: () => void | Promise<void>;
  onSignOutEverywhere?: () => void | Promise<void>;
  children: ReactNode;
}

export function AppShell({
  pageTitle,
  navItems,
  userName,
  userRole,
  onSignOut,
  onSignOutEverywhere,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (drawerOpen) {
      wasOpenRef.current = true;
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      closeButtonRef.current?.focus();

      const handleKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          setDrawerOpen(false);
        }
      };

      document.addEventListener("keydown", handleKeyDown);
      return () => {
        document.removeEventListener("keydown", handleKeyDown);
        document.body.style.overflow = prevOverflow;
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [drawerOpen]);

  const renderSidebarContent = (isMobile: boolean) => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        <div className="flex h-16 items-center justify-between border-b border-ink-200/80 px-5">
          <Link
            to="/"
            onClick={() => {
              if (isMobile) setDrawerOpen(false);
            }}
            className="inline-flex items-center gap-2.5 text-ink-900 hover:text-brand-700 transition-colors"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-brand-600 to-accent-600 text-white shadow-xs">
              <Stethoscope className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="font-display text-body font-bold tracking-tight">SunoCare AI</span>
          </Link>

          {isMobile && (
            <button
              ref={closeButtonRef}
              type="button"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation menu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-600 hover:bg-ink-100 hover:text-ink-900 cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav aria-label="Workspace navigation" className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? "page" : undefined}
                onClick={() => {
                  if (isMobile) setDrawerOpen(false);
                }}
                className={clsx(
                  "relative flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2 text-small font-medium transition-colors duration-150",
                  isActive
                    ? "bg-brand-50 text-brand-700 shadow-xs"
                    : "text-ink-700 hover:bg-ink-100/80 hover:text-ink-900"
                )}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-brand-600"
                  />
                )}
                <Icon
                  className={clsx("h-5 w-5 shrink-0", isActive ? "text-brand-600" : "text-ink-500")}
                  aria-hidden="true"
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-ink-200/80 p-4 space-y-3">
        <div className="flex items-center gap-3">
          <Avatar name={userName} size="md" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-small font-semibold text-ink-900">{userName}</p>
            <p className="truncate text-caption capitalize text-ink-500">{userRole}</p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void onSignOut()}
          leftIcon={<LogOut className="h-4 w-4" aria-hidden="true" />}
          className="w-full"
        >
          Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-surface-page text-ink-900">
      <a
        href="#app-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-small focus:font-semibold focus:text-white focus:shadow-md"
      >
        Skip to main content
      </a>

      {/* Desktop left sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-ink-200/80">
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile drawer overlay */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation menu">
          <div
            className="fixed inset-0 bg-ink-900/40 backdrop-blur-[1px] transition-opacity duration-200"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] border-r border-ink-200 shadow-lg transition-transform duration-200 ease-out">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-ink-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-expanded={drawerOpen}
              aria-label="Open navigation menu"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-ink-700 hover:bg-ink-100 lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="text-caption font-medium capitalize text-ink-500">
                {userRole} workspace
              </p>
              <p className="font-display text-h4 font-bold text-ink-900 truncate">{pageTitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <p className="hidden sm:block shrink-0 text-caption font-medium text-ink-500">
              {new Date().toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
                weekday: "short",
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </p>
            {onSignOutEverywhere && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => void onSignOutEverywhere()}
              >
                Sign out everywhere
              </Button>
            )}
          </div>
        </header>

        <main id="app-main-content" className="flex-1 bg-page-mesh p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-5xl animate-page-enter">{children}</div>
        </main>
      </div>
    </div>
  );
}
