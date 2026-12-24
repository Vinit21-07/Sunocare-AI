import { Languages, LayoutDashboard, Mic, User } from "lucide-react";
import { type AppShellNavItem } from "../components/layout/AppShell";

export const patientNavItems: AppShellNavItem[] = [
  {
    label: "Dashboard",
    to: "/patient",
    icon: LayoutDashboard,
  },
  {
    label: "Voice check",
    to: "/patient/voice-check",
    icon: Mic,
  },
  {
    label: "Translation check",
    to: "/patient/translation-check",
    icon: Languages,
  },
  {
    label: "Profile",
    to: "/patient/profile",
    icon: User,
  },
];

export const doctorNavItems: AppShellNavItem[] = [
  {
    label: "Dashboard",
    to: "/doctor",
    icon: LayoutDashboard,
  },
];
