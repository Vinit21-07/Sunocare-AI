import { type ComponentType, type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import clsx from "clsx";
import { ChevronDown, LogOut, Menu, Stethoscope, X } from "lucide-react";
import { clearSavedRole } from "../../lib/roleStorage";
import { ApiError, changeDoctorPassword } from "../../lib/api";
import { Alert, Avatar, Button, Input, Modal } from "../ui";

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
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordUpdated, setPasswordUpdated] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const location = useLocation();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const accountMenuRef = useRef<HTMLDivElement>(null);
  const accountMenuButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);

  const handleChangePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordError(null);
    setPasswordUpdated(false);
    if (!currentPassword) {
      setPasswordError("Enter your current password.");
      return;
    }
    if (newPassword.length < 10 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      setPasswordError("New password must be at least 10 characters and include a letter and a number.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    setIsChangingPassword(true);
    try {
      await changeDoctorPassword({ current_password: currentPassword, new_password: newPassword });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordUpdated(true);
    } catch (error) {
      setPasswordError(
        error instanceof ApiError ? error.message : "Unable to update your password right now."
      );
    } finally {
      setIsChangingPassword(false);
    }
  };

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

  useEffect(() => {
    if (!accountMenuOpen) return;
    accountMenuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    const handleClickOutside = (event: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setAccountMenuOpen(false);
        accountMenuButtonRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [accountMenuOpen]);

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
            <div className="relative" ref={accountMenuRef}>
              <button
                ref={accountMenuButtonRef}
                type="button"
                aria-label={`Account menu for ${userName}`}
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                aria-controls="doctor-account-menu"
                onClick={() => setAccountMenuOpen((open) => !open)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-ink-200 bg-white px-2.5 text-small font-semibold text-ink-800 hover:bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-600 sm:px-3.5"
              >
                <Avatar name={userName} size="sm" />
                <span className="hidden max-w-36 truncate sm:inline">{userName}</span>
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              </button>
              {accountMenuOpen && (
                <div
                  id="doctor-account-menu"
                  role="menu"
                  aria-label={`${userRole} account`}
                  onKeyDown={(event) => {
                    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
                    event.preventDefault();
                    const items = Array.from(
                      event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')
                    );
                    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
                    const nextIndex = event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? items.length - 1
                        : (currentIndex + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
                    items[nextIndex]?.focus();
                  }}
                  className="absolute right-0 top-full z-30 mt-2 w-56 rounded-2xl border border-ink-200 bg-white p-1.5 shadow-lg"
                >
                  <Link
                    role="menuitem"
                    to={userRole === "doctor" ? "/doctor" : "/patient"}
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex min-h-[44px] items-center rounded-xl px-3 py-2 text-small font-medium text-ink-700 hover:bg-ink-100"
                  >
                    {userRole === "doctor" ? "Dashboard" : "Patient dashboard"}
                  </Link>
                  {userRole === "doctor" && (
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        setPasswordError(null);
                        setPasswordUpdated(false);
                        setChangePasswordOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center rounded-xl px-3 py-2 text-left text-small font-medium text-ink-700 hover:bg-ink-100"
                    >
                      Change password
                    </button>
                  )}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      clearSavedRole();
                      setAccountMenuOpen(false);
                      void onSignOut();
                    }}
                    className="flex min-h-[44px] w-full items-center rounded-xl px-3 py-2 text-left text-small font-medium text-ink-700 hover:bg-ink-100"
                  >
                    Switch role
                  </button>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      void onSignOut();
                    }}
                    className="flex min-h-[44px] w-full items-center rounded-xl px-3 py-2 text-left text-small font-medium text-ink-700 hover:bg-ink-100"
                  >
                    Sign out
                  </button>
                  {onSignOutEverywhere && (
                    <button
                      role="menuitem"
                      type="button"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        void onSignOutEverywhere();
                      }}
                      className="flex min-h-[44px] w-full items-center rounded-xl px-3 py-2 text-left text-small font-medium text-danger-700 hover:bg-danger-50"
                    >
                      Sign out everywhere
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="app-main-content" className="flex-1 bg-page-mesh p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-5xl animate-page-enter">{children}</div>
        </main>
      </div>
      <Modal
        open={changePasswordOpen}
        onClose={() => setChangePasswordOpen(false)}
        title="Change password"
      >
        {passwordUpdated ? (
          <div className="space-y-4">
            <Alert variant="success">
              Password updated. Other active sessions have been signed out.
            </Alert>
            <Button variant="primary" onClick={() => setChangePasswordOpen(false)}>
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={(event) => void handleChangePassword(event)} className="space-y-4">
            {passwordError && <Alert variant="danger" title="Password not changed">{passwordError}</Alert>}
            <Input
              label="Current password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
            />
            <Input
              label="New password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              hint="At least 10 characters, including a letter and a number."
            />
            <Input
              label="Confirm new password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="ghost" onClick={() => setChangePasswordOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={isChangingPassword}>
                Update password
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
