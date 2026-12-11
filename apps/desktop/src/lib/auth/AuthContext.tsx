import { createContext, useContext, useEffect, useSyncExternalStore, type ReactNode } from "react";
import type { AuthSnapshot, AuthStore } from "./authStore";

// Shorter than the 15-minute access token so it is always renewed in time.
const RENEW_INTERVAL_MS = 10 * 60 * 1000;

const AuthStoreContext = createContext<AuthStore | undefined>(undefined);

/** Shares the auth store with components and renews the session while signed in. */
export function AuthProvider({ store, children }: { store: AuthStore; children: ReactNode }) {
  const { status } = useSyncExternalStore(store.subscribe, store.getSnapshot);

  useEffect(() => {
    if (status !== "signedIn") return;
    const timer = setInterval(() => void store.renew(), RENEW_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [status, store]);

  return <AuthStoreContext.Provider value={store}>{children}</AuthStoreContext.Provider>;
}

export function useAuth(): AuthSnapshot & Pick<AuthStore, "signIn" | "signOut" | "setUser" | "restore" | "temporaryPassword"> {
  const store = useContext(AuthStoreContext);
  if (!store) throw new Error("useAuth must be used within an AuthProvider");
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return {
    ...snapshot,
    // Read with the snapshot: it changes only on sign-in, setUser, sign-out and restore, which all set a new snapshot.
    temporaryPassword: store.temporaryPassword,
    signIn: store.signIn,
    signOut: store.signOut,
    setUser: store.setUser,
    restore: store.restore,
  };
}
