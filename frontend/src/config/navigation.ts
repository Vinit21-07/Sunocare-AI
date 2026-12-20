import { LayoutDashboard, Mic, User } from "lucide-react";
import { type AppShellNavItem } from "../components/layout/AppShell";

export const patientNavItems: AppShellNavItem[] = [
  {
    label: "Dashboard",
    to: "/patient",
    icon: LayoutDashboard,
  },
  {
    label: "Microphone check",
    to: "/patient/microphone-test",
    icon: Mic,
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
