import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import clsx from "clsx";
import { Check, Search } from "lucide-react";
import { AppShell } from "../components/layout";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorState,
  Input,
  Skeleton,
  useToast,
} from "../components/ui";
import { patientNavItems } from "../config/navigation";
import { useAuth } from "../features/auth/AuthContext";
import {
  ApiError,
  fetchLanguages,
  fetchPatientProfile,
  updatePatientProfile,
} from "../lib/api";

export function PatientProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const profileQuery = useQuery({
    queryKey: ["patient", "profile"],
    queryFn: fetchPatientProfile,
  });

  const languagesQuery = useQuery({
    queryKey: ["languages"],
    queryFn: fetchLanguages,
  });

  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [initialized, setInitialized] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    full_name?: string;
    preferred_language?: string;
    date_of_birth?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (profileQuery.data && !initialized) {
      setFullName(profileQuery.data.full_name);
      setDateOfBirth(profileQuery.data.date_of_birth ?? "");
      setPreferredLanguage(profileQuery.data.preferred_language ?? "");
      setInitialized(true);
    }
  }, [profileQuery.data, initialized]);

  const filteredLanguages = useMemo(() => {
    const items = languagesQuery.data ?? [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (lang) =>
        lang.english_name.toLowerCase().includes(q) ||
        lang.native_name.toLowerCase().includes(q)
    );
  }, [languagesQuery.data, searchQuery]);

  const hasChanges = useMemo(() => {
    if (!profileQuery.data) return false;
    return (
      fullName.trim() !== profileQuery.data.full_name ||
      preferredLanguage !== (profileQuery.data.preferred_language ?? "") ||
      dateOfBirth !== (profileQuery.data.date_of_birth ?? "")
    );
  }, [profileQuery.data, fullName, preferredLanguage, dateOfBirth]);

  const isFormValid = fullName.trim().length >= 2 && preferredLanguage.length > 0;

  const handleSignOut = async () => {
    await logout();
    navigate("/", { replace: true });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSaving || !isFormValid || !hasChanges) return;

    setFormError(null);
    setFieldErrors({});
    setIsSaving(true);

    try {
      const updated = await updatePatientProfile({
        full_name: fullName.trim(),
        preferred_language: preferredLanguage,
        date_of_birth: dateOfBirth.trim() ? dateOfBirth.trim() : null,
      });

      queryClient.setQueryData(["patient", "profile"], updated);
      await queryClient.invalidateQueries({ queryKey: ["patient", "dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });

      toast({
        title: "Profile saved",
        description: "Your preferred language and details have been updated.",
        variant: "success",
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.message);
        setFieldErrors({
          full_name: err.fieldErrors.full_name,
          preferred_language: err.fieldErrors.preferred_language,
          date_of_birth: err.fieldErrors.date_of_birth,
        });
      } else {
        setFormError("Unable to save profile right now. Please try again.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = profileQuery.data?.full_name ?? user?.full_name ?? "Patient";
  const isLoading = profileQuery.isLoading || languagesQuery.isLoading;
  const isError = profileQuery.isError || languagesQuery.isError;

  return (
    <AppShell
      pageTitle="Profile"
      navItems={patientNavItems}
      userName={displayName}
      userRole="patient"
      onSignOut={handleSignOut}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-h1 font-bold text-ink-900">Your profile</h1>
          <p className="mt-1 text-body text-ink-600">
            Manage your name, optional date of birth, and preferred consultation language.
          </p>
        </div>

        {isLoading && (
          <div className="space-y-4" aria-label="Loading profile">
            <Skeleton variant="rectangular" className="h-44 rounded-2xl" />
            <Skeleton variant="rectangular" className="h-64 rounded-2xl" />
          </div>
        )}

        {isError && (
          <ErrorState
            title="Could not load profile"
            message="We could not load your profile or language list. Please try again."
            onRetry={() => {
              void profileQuery.refetch();
              void languagesQuery.refetch();
            }}
          />
        )}

        {!isLoading && !isError && profileQuery.data && (
          <form onSubmit={handleSubmit} noValidate className="space-y-6">
            {formError && (
              <Alert variant="danger" title="Could not save profile">
                {formError}
              </Alert>
            )}

            <Card>
              <CardHeader>
                <h2 className="text-h4 font-semibold text-ink-900">Personal details</h2>
              </CardHeader>
              <CardBody className="grid gap-5 sm:grid-cols-2">
                <Input
                  label="Full name"
                  name="full_name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={fieldErrors.full_name}
                />

                <Input
                  label="Email address"
                  name="email"
                  value={profileQuery.data.email}
                  readOnly
                  disabled
                  hint="Email cannot be changed here."
                />

                <div className="sm:col-span-2 max-w-xs">
                  <Input
                    label="Date of birth"
                    name="date_of_birth"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    hint="Optional. Helps your doctor. You can leave this blank."
                    error={fieldErrors.date_of_birth}
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader className="space-y-1">
                <h2 className="text-h4 font-semibold text-ink-900">Preferred language</h2>
                <p className="text-small text-ink-600">
                  The app interface is in English for now. This setting controls the language you
                  speak and receive translations in.
                </p>
              </CardHeader>
              <CardBody className="space-y-4">
                <div className="relative max-w-md">
                  <Input
                    label="Search languages"
                    name="language_search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search in English or native script (e.g., Marathi, मराठी)..."
                    className="pl-10"
                  />
                  <Search
                    className="pointer-events-none absolute left-3 top-[38px] h-4 w-4 text-ink-400"
                    aria-hidden="true"
                  />
                </div>

                {fieldErrors.preferred_language && (
                  <p role="alert" className="text-small font-medium text-danger-700">
                    {fieldErrors.preferred_language}
                  </p>
                )}

                <div
                  role="radiogroup"
                  aria-label="Preferred consultation language"
                  className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                >
                  {filteredLanguages.map((lang) => {
                    const isSelected = preferredLanguage === lang.code;
                    const isPlanned = !lang.selectable;

                    return (
                      <button
                        key={lang.code}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        aria-disabled={isPlanned}
                        disabled={isPlanned}
                        onClick={() => {
                          if (!isPlanned) {
                            setPreferredLanguage(lang.code);
                          }
                        }}
                        className={clsx(
                          "flex flex-col justify-between gap-2 rounded-xl border p-4 text-left transition-colors duration-150",
                          isPlanned
                            ? "cursor-not-allowed border-ink-200 bg-ink-50/70 opacity-65"
                            : isSelected
                              ? "cursor-pointer border-brand-600 bg-brand-50/70 ring-2 ring-brand-600"
                              : "cursor-pointer border-ink-200 bg-white hover:border-brand-300 hover:bg-brand-50/30"
                        )}
                      >
                        <div className="flex items-start justify-between gap-2 w-full">
                          <div>
                            <p className="text-h4 font-semibold text-ink-900">
                              {lang.native_name}
                            </p>
                            <p className="text-small text-ink-600">{lang.english_name}</p>
                          </div>
                          {isSelected && (
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white">
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <Badge variant={isPlanned ? "neutral" : "info"}>
                            {isPlanned ? "Planned" : "In development"}
                          </Badge>
                          {isPlanned && (
                            <span className="text-caption text-ink-500">
                              Planned: not available yet
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CardBody>
            </Card>

            <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-ink-200/90 bg-white/90 p-4 shadow-md backdrop-blur-md">
              <p className="text-caption text-ink-600">
                {hasChanges ? "You have unsaved changes." : "All changes saved."}
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isSaving}
                disabled={!hasChanges || !isFormValid}
              >
                Save profile
              </Button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
