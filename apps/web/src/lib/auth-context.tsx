"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  getWrongAppMessage,
  type AuthUser,
  type LoginInput,
} from "@footconnect/shared";
import { useQueryClient } from "@tanstack/react-query";
import { api, setAccessToken } from "./api";

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  /** Why the user was signed out automatically, shown on the sign-in page. */
  notice: string | null;
  login: (input: LoginInput) => Promise<void>;
  logout: () => Promise<void>;
  setUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  // Restore the session on load via the httpOnly refresh cookie. The API refuses
  // (and ends) sessions whose account doesn't belong on the dashboard, such as a
  // Player's; tell them why instead of silently showing the sign-in page.
  useEffect(() => {
    api
      .refresh()
      .then((res) => {
        setAccessToken(res.accessToken);
        setUser(res.user);
      })
      .catch((error: unknown) => {
        setAccessToken(null);
        setUser(null);
        setNotice(getWrongAppMessage(error));
        queryClient.clear();
      })
      .finally(() => setLoading(false));
  }, [queryClient]);

  const login = useCallback(async (input: LoginInput) => {
    const res = await api.login(input);
    setAccessToken(res.accessToken);
    setUser(res.user);
    setNotice(null);
  }, []);

  const logout = useCallback(async () => {
    await api.logout();
    setAccessToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{ user, loading, notice, login, logout, setUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within an AuthProvider");
  return ctx;
}
