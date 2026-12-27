import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

import { LanguageDropdown } from "../components/ui/LanguageDropdown";
import { getPatientLanguage, getPatientLanguageMetadata, getPatientStrings, normalizePatientLanguage, patientLanguageOptions, savePatientLanguage } from "../content/patientLanguage";
import { AppShell } from "../components/layout";
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  ErrorState,
  Input,
  Skeleton,
  useToast,
} from "../components/ui";
import { localizedPatientNavItems } from "../config/navigation";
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
  const [preferredLanguage, setPreferredLanguage] = useState<string>(() => getPatientLanguage() ?? "en-IN");
  const strings = getPatientStrings(preferredLanguage);
  const [initialized, setInitialized] = useState(false);

  const [fieldErrors, setFieldErrors] = useState<{
    full_name?: string;
    preferred_language?: string;
    date_of_birth?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    if (profileQuery.data && !initialized) {
      setFullName(profileQuery.data.full_name);
      setDateOfBirth(profileQuery.data.date_of_birth ?? "");
      setPreferredLanguage(normalizePatientLanguage(profileQuery.data.preferred_language ?? getPatientLanguage() ?? "en-IN"));
      setInitialized(true);
    }
  }, [profileQuery.data, initialized]);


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
    setSavedNotice(false);
    setFieldErrors({});
    setIsSaving(true);

    try {
      const updated = await updatePatientProfile({
        full_name: fullName.trim(),
        preferred_language: preferredLanguage,
        date_of_birth: dateOfBirth.trim() ? dateOfBirth.trim() : null,
      });

      queryClient.setQueryData(["patient", "profile"], updated);
      savePatientLanguage(normalizePatientLanguage(updated.preferred_language ?? preferredLanguage));
      await queryClient.invalidateQueries({ queryKey: ["patient", "dashboard"] });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });

      setSavedNotice(true);
      toast({
        title: strings.profile.saved,
        description: strings.profile.savedDescription,
        variant: "success",
      });
    } catch (err) {
      if (err instanceof ApiError) {
        setFormError(err.status >= 500 ? strings.profile.saveErrorTitle : err.message);
        setFieldErrors({
          full_name: err.fieldErrors.full_name,
          preferred_language: err.fieldErrors.preferred_language,
          date_of_birth: err.fieldErrors.date_of_birth,
        });
      } else {
        setFormError(strings.profile.saveError);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = profileQuery.data?.full_name ?? user?.full_name ?? strings.profile.patientName;
  const isLoading = profileQuery.isLoading || languagesQuery.isLoading;
  const isError = profileQuery.isError || languagesQuery.isError;

  return (
    <AppShell
      pageTitle={strings.profile.title}
      navItems={localizedPatientNavItems(strings.nav)}
      userName={displayName}
      userRole="patient"
      onSignOut={handleSignOut}
    >
      <div className="space-y-6">
        <div>
          <h1 className="text-h1 font-bold text-ink-900">{strings.profile.title}</h1>
          <p className="mt-1 text-body text-ink-600">{strings.profile.description}</p>
        </div>

        {isLoading && (
          <div className="space-y-4" aria-label={strings.common.loading} role="status">
            <Skeleton variant="rectangular" className="h-44 rounded-2xl" />
            <Skeleton variant="rectangular" className="h-64 rounded-2xl" />
          </div>
        )}

        {isError && (
          <ErrorState
            title={strings.profile.loadErrorTitle}
            message={strings.profile.loadError}
            onRetry={() => {
              void profileQuery.refetch();
              void languagesQuery.refetch();
            }}
          />
        )}

        {!isLoading && !isError && profileQuery.data && (
          <form onSubmit={handleSubmit} noValidate className="space-y-6" aria-label={strings.profile.title}>
            {formError && (
              <Alert variant="danger" title={strings.profile.saveErrorTitle}>
                {formError}
              </Alert>
            )}
            {savedNotice && <Alert variant="success">{strings.profile.savedDescription}</Alert>}

            <Card>
              <CardHeader>
                <h2 className="text-h4 font-semibold text-ink-900">{strings.profile.details}</h2>
              </CardHeader>
              <CardBody className="grid gap-5 sm:grid-cols-2">
                <Input
                  label={strings.profile.fullName}
                  name="full_name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  error={fieldErrors.full_name}
                />

                <Input
                  label={strings.profile.email}
                  name="email"
                  value={profileQuery.data.email}
                  readOnly
                  disabled
                  hint={strings.profile.emailHint}
                />

                <div className="sm:col-span-2 max-w-xs">
                  <Input
                    label={strings.profile.dateOfBirth}
                    name="date_of_birth"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    hint={strings.profile.dateHint}
                    error={fieldErrors.date_of_birth}
                  />
                </div>
              </CardBody>
            </Card>

            <Card>
              <CardHeader className="space-y-1">
                <h2 className="text-h4 font-semibold text-ink-900">{strings.profile.preferredLanguage}</h2>
                <p className="text-small text-ink-600">{strings.profile.languageDescription}</p>
              </CardHeader>
              <CardBody className="space-y-4">
                <LanguageDropdown
                  options={patientLanguageOptions}
                  value={preferredLanguage || "en-IN"}
                  onChange={(value) => setPreferredLanguage(value)}
                  label={strings.language.label}
                  searchPlaceholder={strings.language.searchPlaceholder}
                  betaLabel={strings.language.beta}
                  noResults={strings.language.noLanguageResults}
                />

                {fieldErrors.preferred_language && (
                  <p role="alert" className="text-small font-medium text-danger-700">
                    {fieldErrors.preferred_language}
                  </p>
                )}

                <p className="text-caption text-ink-600">{getPatientLanguageMetadata(preferredLanguage).beta ? strings.language.beta : strings.profile.languageAvailable}</p>
              </CardBody>
            </Card>

            <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-2xl border border-ink-200/90 bg-white/90 p-4 shadow-md backdrop-blur-md">
              <p className="text-caption text-ink-600">
                {hasChanges ? strings.profile.unsavedChanges : savedNotice ? strings.profile.saved : ""}
              </p>
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isSaving}
                disabled={!hasChanges || !isFormValid}
              >
                {strings.profile.save}
              </Button>
            </div>
          </form>
        )}
      </div>
    </AppShell>
  );
}
