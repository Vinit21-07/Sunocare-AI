import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router-dom";
import { AUTH_UNAUTHORIZED_EVENT } from "../../lib/api";
import { getSavedRole } from "../../lib/roleStorage";

export function AuthSessionRedirect() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  useEffect(() => {
    const handleUnauthorized = () => {
      const savedRole = getSavedRole();
      const isPublicPatientRoute = location.pathname === "/start" || location.pathname === "/track";
      if (savedRole === "patient" || isPublicPatientRoute) {
        queryClient.setQueryData(["auth", "me"], null);
        return;
      }
      if (savedRole !== "doctor" || location.pathname === "/doctor/login") return;

      const currentPath = `${location.pathname}${location.search}`;
      queryClient.setQueryData(["auth", "me"], null);
      navigate(`/doctor/login?next=${encodeURIComponent(currentPath)}`, { replace: true });
    };

    window.addEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [location.pathname, location.search, navigate, queryClient]);

  return null;
}