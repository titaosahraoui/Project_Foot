import type { AuthUser, LoginInput } from "@footconnect/shared";
import type { Session, SessionState } from "./session";

export type AuthSnapshot =
  | { status: "loading"; user: null; notice: null }
  | { status: "signedIn"; user: AuthUser; notice: null }
  /** `notice` says why the app signed the user out by itself, for the sign-in screen. */
  | { status: "signedOut"; user: null; notice: string | null }
  /** At launch the API could not be reached; the stored token is kept for a retry. */
  | { status: "unreachable"; user: null; notice: null };

/**
 * The signed-in user, outside React. The router's `beforeLoad` gates read `auth.user` at the
 * moment they run (so a gate right after sign-in already sees the user), and components
 * subscribe through `useAuth`.
 */
export function createAuthStore({
  session,
  clearCache,
}: {
  session: Session;
  /** Drops every cached query, so one account never sees another's data. */
  clearCache: () => void;
}) {
  let snapshot: AuthSnapshot = { status: "loading", user: null, notice: null };
  const listeners = new Set<() => void>();

  function set(next: AuthSnapshot) {
    snapshot = next;
    for (const listener of listeners) listener();
  }

  function settle(state: SessionState) {
    if (state.status === "signedIn") {
      set({ status: "signedIn", user: state.user, notice: null });
    } else if (state.status === "signedOut") {
      set({ status: "signedOut", user: null, notice: state.notice });
      clearCache();
    } else if (snapshot.status !== "signedIn") {
      // Unreachable while signed in keeps the session: the next renewal tries again.
      set({ status: "unreachable", user: null, notice: null });
    }
  }

  return {
    get user(): AuthUser | null {
      return snapshot.user;
    },
    getSnapshot: (): AuthSnapshot => snapshot,
    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    async restore(): Promise<void> {
      settle(await session.restore());
    },
    async renew(): Promise<void> {
      settle(await session.renew());
    },
    /** Errors reach the sign-in form. */
    async signIn(input: LoginInput): Promise<void> {
      settle(await session.signIn(input));
    },
    async signOut(): Promise<void> {
      await session.signOut();
      set({ status: "signedOut", user: null, notice: null });
      clearCache();
    },
    setUser(user: AuthUser): void {
      if (snapshot.status === "signedIn") set({ status: "signedIn", user, notice: null });
    },
  };
}

export type AuthStore = ReturnType<typeof createAuthStore>;
