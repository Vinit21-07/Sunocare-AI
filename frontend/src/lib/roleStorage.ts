export type SavedRole = "patient" | "doctor";

export const ROLE_STORAGE_KEY = "sunocare_role";

export function getSavedRole(): SavedRole | null {
  if (typeof window === "undefined") return null;
  const val = window.localStorage.getItem(ROLE_STORAGE_KEY);
  return val === "patient" || val === "doctor" ? val : null;
}

export function setSavedRole(role: SavedRole): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(ROLE_STORAGE_KEY, role);
}

export function clearSavedRole(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(ROLE_STORAGE_KEY);
}
