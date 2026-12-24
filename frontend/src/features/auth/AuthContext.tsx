import { createContext, type ReactNode, useCallback, useContext } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type AuthUser,
  fetchCurrentUser,
  loginAccount,
  type LoginPayload,
  logoutAccount,
  logoutAllAccounts,
  registerAccount,
  type RegisterPayload,
} from "../../lib/api";

export interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const AUTH_QUERY_KEY = ["auth", "me"] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchCurrentUser,
    retry: false,
    staleTime: 15 * 60 * 1000,
  });

  const login = useCallback(
    async (payload: LoginPayload): Promise<AuthUser> => {
      const user = await loginAccount(payload);
      queryClient.setQueryData(AUTH_QUERY_KEY, user);
      return user;
    },
    [queryClient]
  );

  const register = useCallback(
    async (payload: RegisterPayload): Promise<AuthUser> => {
      const user = await registerAccount(payload);
      queryClient.setQueryData(AUTH_QUERY_KEY, user);
      return user;
    },
    [queryClient]
  );

  const logout = useCallback(async (): Promise<void> => {
    await logoutAccount();
    queryClient.setQueryData(AUTH_QUERY_KEY, null);
  }, [queryClient]);

  const logoutAll = useCallback(async (): Promise<void> => {
    await logoutAllAccounts();
    queryClient.setQueryData(AUTH_QUERY_KEY, null);
  }, [queryClient]);

  const refreshUser = useCallback(async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEY });
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user: data ?? null,
        isLoading,
        login,
        register,
        logout,
        logoutAll,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
