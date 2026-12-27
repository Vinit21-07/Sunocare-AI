import { FileClock, Languages, LayoutDashboard, Mic, User } from "lucide-react";
import { type AppShellNavItem } from "../components/layout/AppShell";

export const patientNavItems: AppShellNavItem[] = [
  { label: "Dashboard", to: "/patient", icon: LayoutDashboard },
  { label: "Voice check", to: "/patient/voice-check", icon: Mic },
  { label: "Translation check", to: "/patient/translation-check", icon: Languages },
  { label: "Profile", to: "/patient/profile", icon: User },
];

export const doctorNavItems: AppShellNavItem[] = [
  { label: "Dashboard", to: "/doctor", icon: LayoutDashboard },
  { label: "Patient records", to: "/doctor?records=1", icon: FileClock },
];

export function localizedPatientNavItems(labels: { dashboard: string; voiceCheck: string; translationCheck: string; profile: string }): AppShellNavItem[] {
  return [
    { label: labels.dashboard, to: "/patient", icon: LayoutDashboard },
    { label: labels.voiceCheck, to: "/patient/voice-check", icon: Mic },
    { label: labels.translationCheck, to: "/patient/translation-check", icon: Languages },
    { label: labels.profile, to: "/patient/profile", icon: User },
  ];
}
