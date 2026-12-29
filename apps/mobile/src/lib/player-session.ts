import { createApiClient } from "@footconnect/api-client";
import {
  getWrongAppMessage,
  hasStatus,
  type AppleSignInDto,
  type AuthResponse,
  type AuthUser,
  type DeleteAccountInput,
  type GoogleSignInDto,
  type LoginInput,
  type RegisterInput,
} from "@footconnect/shared";

type Storage = Pick<
  typeof import("./token-storage"),
  "getRefreshToken" | "saveRefreshToken" | "clearRefreshToken"
>;
/** What signing out has to do about this phone's pushes. */
interface PhonePushes {
  /** The address the phone last registered with, or null. */
  address: () => Promise<string | null>;
  /** Stops them on the phone itself. */
  stop: () => Promise<void>;
  /** They have stopped: there is no address to remove any more. */
  forget: () => Promise<void>;
}
type Listener = (user: AuthUser | null, notice: string | null) => void;

interface Session {
  token: string;
  refreshToken: string;
  renew: (token: string) => Promise<void>;
}

export function createPlayerSession(baseUrl: string, storage: Storage, pushes: PhonePushes) {
  // Login and refresh must never try to renew themselves.
  const auth = createApiClient({ baseUrl, surface: "mobile" });
  let current: Session | null = null;
  let listener: Listener | undefined;
  let restoring: Promise<void> | undefined;
  let latestSignIn = 0;
  let writes = Promise.resolve();

  // SecureStore writes cannot be cancelled. A later logout or login must win.
  function persist(token: string | null) {
    const write = writes.then(() =>
      token ? storage.saveRefreshToken(token) : storage.clearRefreshToken(),
    );
    writes = write.catch(() => undefined);
    return write;
  }

  function end(notice: string | null) {
    current = null;
    listener?.(null, notice);
    return persist(null);
  }

  /** Ends the session at the API, and this phone's pushes for its account. */
  async function leave(refreshToken: string) {
    const pushToken = (await pushes.address().catch(() => null)) ?? undefined;
    try {
      await auth.logout(refreshToken, pushToken);
    } catch {
      if (pushToken) await stopPushes();
      return;
    }
    // A Player who signed in meanwhile keeps theirs, here and in `stopPushes`.
    if (pushToken && !current) await pushes.forget().catch(() => undefined);
  }

  /** The API would keep sending them here. Until this works, every launch with nobody signed in tries again. */
  async function stopPushes() {
    if (current) return;
    try {
      await pushes.stop();
      if (!current) await pushes.forget();
    } catch {
      // Offline, or the phone refused.
    }
  }

  async function rotate(session: Session) {
    let result: AuthResponse;
    try {
      result = await auth.refresh(session.refreshToken);
    } catch (error) {
      if (current !== session) return;
      const wrongApp = getWrongAppMessage(error);
      if (wrongApp || (hasStatus(error) && error.status === 401)) {
        await end(wrongApp ?? "Your session has ended. Please sign in again.");
        // The phone is still registered, and nobody is here to sign out.
        void leave(session.refreshToken);
        return;
      }
      throw error;
    }
    if (current !== session) {
      // Logout may have revoked the old token just after the server rotated it.
      if (result.refreshToken)
        void auth.logout(result.refreshToken).catch(() => undefined);
      return;
    }
    session.token = result.accessToken;
    if (result.refreshToken) {
      session.refreshToken = result.refreshToken;
      await persist(result.refreshToken);
    }
    if (current === session) listener?.(result.user, null);
  }

  function start(refreshToken: string, token: string) {
    let pending: Promise<void> | undefined;
    const session: Session = {
      token,
      refreshToken,
      async renew(rejectedToken) {
        // A late 401 from before the rotation can already use the new token.
        if (current !== session || session.token !== rejectedToken) return;
        pending ??= rotate(session).finally(() => {
          pending = undefined;
        });
        await pending;
      },
    };
    current = session;
    return session;
  }

  /** The Player can leave a slow sign-in and start another: only the last one started counts. */
  async function signIn(request: Promise<AuthResponse>) {
    const attempt = ++latestSignIn;
    const result = await request;
    if (!result.refreshToken) throw new Error("Missing refresh token");
    if (attempt !== latestSignIn) {
      void auth.logout(result.refreshToken).catch(() => undefined);
      return;
    }
    const session = start(result.refreshToken, result.accessToken);
    await persist(result.refreshToken);
    if (current === session) listener?.(result.user, null);
  }

  async function restoreStored() {
    // Claim this attempt before even reading storage. Logout can race that read.
    const session = start("", "");
    try {
      const token = await storage.getRefreshToken();
      if (current !== session) return;
      if (!token) {
        current = null;
        void pushes.address().then((address) => (address ? stopPushes() : undefined), () => undefined);
        return;
      }
      session.refreshToken = token;
      await session.renew("");
    } catch (error) {
      if (current === session) current = null;
      throw error;
    }
  }

  const api = createApiClient({
    baseUrl,
    surface: "mobile",
    getSession: () => current,
  });

  return {
    api,
    subscribe(callback: Listener) {
      listener = callback;
      return () => {
        listener = undefined;
      };
    },
    restore() {
      if (restoring) return restoring;
      if (current) return Promise.resolve();
      restoring = restoreStored().finally(() => {
        restoring = undefined;
      });
      return restoring;
    },
    login: async (input: LoginInput) => signIn(auth.login(input)),
    register: async (input: RegisterInput) =>
      signIn(auth.register(input)),
    /** Starts a Google or Apple sign-in, so an older one no longer counts. */
    createSignInNonce() {
      latestSignIn++;
      return auth.createSignInNonce();
    },
    signInWithGoogle: async (input: GoogleSignInDto) =>
      signIn(auth.signInWithGoogle(input)),
    signInWithApple: async (input: AppleSignInDto) =>
      signIn(auth.signInWithApple(input)),
    async logout() {
      const token = current?.refreshToken;
      await end(null);
      if (token) await leave(token);
    },
    /** Rejects, still signed in, when the API refuses. */
    async deleteAccount(input: DeleteAccountInput) {
      const session = current;
      await api.deleteMyAccount(input);
      // A request sent meanwhile may have found the session ended already, and said only that.
      if (current === session || current === null) await end("Your account was deleted.");
    },
  };
}
