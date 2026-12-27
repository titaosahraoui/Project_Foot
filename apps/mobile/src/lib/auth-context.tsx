import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  type AuthUser,
  type DeleteAccountInput,
  type LoginInput,
  type RegisterInput,
} from "@footconnect/shared";
import { useQueryClient } from "@tanstack/react-query";
import { playerSession } from "./api";

interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  /** Why the user was signed out automatically, shown on the sign-in screen. */
  notice: string | null;
  retryRestore: (() => void) | null;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
  deleteAccount: (input: DeleteAccountInput) => Promise<void>;
  setUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  const [restoreFailed, setRestoreFailed] = useState(false);
  const restore = useCallback(() => {
    setLoading(true);
    setRestoreFailed(false);
    void playerSession
      .restore()
      .catch(() => {
        setNotice("Couldn't restore your session. Try again in a moment.");
        setRestoreFailed(true);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    const unsubscribe = playerSession.subscribe((next, message) => {
      if (!next) queryClient.clear();
      setUser(next);
      setNotice(message);
      setRestoreFailed(false);
    });
    restore();
    return unsubscribe;
  }, [queryClient, restore]);

  const { login, register, logout, deleteAccount } = playerSession;
  const retryRestore = restoreFailed ? restore : null;
  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        notice,
        retryRestore,
        login,
        register,
        logout,
        deleteAccount,
        setUser: (updated) =>
          setUser((previous) =>
            previous?.id === updated.id ? updated : previous,
          ),
      }}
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
