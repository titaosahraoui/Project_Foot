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
  hasStatus,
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

// Shorter than the 15-minute access token so it is always renewed in time.
const REFRESH_INTERVAL_MS = 10 * 60 * 1000;

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const signedIn = user !== null;

  // Restore the session on load via the httpOnly refresh cookie, and renew it before the 15-minute
  // access token expires. The API refuses (and ends) sessions whose account doesn't belong on the
  // dashboard, such as a Player's, or that were revoked by a password change or reset; tell the
  // user why instead of leaving them on pages that fail.
  const renew = useCallback(
    (wasSignedIn: boolean) =>
      api
        .refresh()
        .then((res) => {
          setAccessToken(res.accessToken);
          setUser(res.user);
        })
        .catch((error: unknown) => {
          const revoked = wasSignedIn && hasStatus(error) && error.status === 401;
          setAccessToken(null);
          setUser(null);
          setNotice(
            getWrongAppMessage(error) ??
              (revoked ? "Your session ended. Please sign in again." : null),
          );
          queryClient.clear();
        }),
    [queryClient],
  );

  useEffect(() => {
    void renew(false).finally(() => setLoading(false));
  }, [renew]);

  useEffect(() => {
    if (!signedIn) return;
    const timer = setInterval(() => void renew(true), REFRESH_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [signedIn, renew]);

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
