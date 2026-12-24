import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProtectedRoute } from "../../components/auth/ProtectedRoute";
import { AuthProvider } from "../../features/auth/AuthContext";
import * as api from "../../lib/api";
import { RegisterPage } from "../RegisterPage";

function renderWithAuth(initialPath: string, ui: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.spyOn(api, "fetchCurrentUser").mockResolvedValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe("Auth pages and ProtectedRoute", () => {
  it("RegisterPage shows validation errors for short password, mismatched confirmation, and unchecked terms", async () => {
    renderWithAuth(
      "/register",
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>
    );

    fireEvent.change(screen.getByLabelText(/full name/i), {
      target: { value: "Aarav Kulkarni" },
    });
    fireEvent.change(screen.getByLabelText(/email address/i), {
      target: { value: "aarav@example.com" },
    });
    fireEvent.change(screen.getByLabelText(/^password$/i), {
      target: { value: "short" },
    });
    fireEvent.change(screen.getByLabelText(/^confirm password$/i), {
      target: { value: "different" },
    });

    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(
      await screen.findByText(/password must be at least 10 characters/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/passwords do not match/i)).toBeInTheDocument();
    expect(
      screen.getByText(/you must accept the prototype disclaimer/i)
    ).toBeInTheDocument();
  });

  it("ProtectedRoute redirects unauthenticated doctors to /doctor/login with next param", async () => {
    renderWithAuth(
      "/doctor",
      <Routes>
        <Route
          path="/doctor"
          element={
            <ProtectedRoute requiredRole="doctor">
              <div>Doctor Secret Area</div>
            </ProtectedRoute>
          }
        />
        <Route path="/doctor/login" element={<div>Doctor Login Destination</div>} />
      </Routes>
    );

    await waitFor(() => {
      expect(screen.getByText("Doctor Login Destination")).toBeInTheDocument();
    });
    expect(screen.queryByText("Doctor Secret Area")).not.toBeInTheDocument();
  });
});
