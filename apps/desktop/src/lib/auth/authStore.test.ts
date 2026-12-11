import type { AuthUser } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { createAuthStore } from "./authStore";
import type { Session, SessionState } from "./session";

const owner = { id: "owner-1", roles: ["PITCH_OWNER"], mustChangePassword: false } as AuthUser;

function fakeSession(outcomes: Partial<Record<"restore" | "renew" | "signIn", SessionState>>) {
  const calls: string[] = [];
  const session: Session = {
    restore: async () => outcomes.restore ?? { status: "signedOut", notice: null },
    renew: async () => outcomes.renew ?? { status: "signedIn", user: owner },
    signIn: async () => outcomes.signIn ?? { status: "signedIn", user: owner },
    signOut: async () => {
      calls.push("signOut");
    },
  };
  return { session, calls };
}

function setup(outcomes: Parameters<typeof fakeSession>[0]) {
  const { session, calls } = fakeSession(outcomes);
  let cacheCleared = 0;
  const store = createAuthStore({ session, clearCache: () => cacheCleared++ });
  return { store, calls, cacheCleared: () => cacheCleared };
}

describe("auth store", () => {
  it("is loading until the session is restored", async () => {
    const { store } = setup({ restore: { status: "signedIn", user: owner } });
    expect(store.getSnapshot().status).toBe("loading");

    await store.restore();

    expect(store.getSnapshot()).toEqual({ status: "signedIn", user: owner, notice: null });
    expect(store.user).toBe(owner);
  });

  it("keeps the owner signed in when a renewal cannot reach the API", async () => {
    const { store, cacheCleared } = setup({ restore: { status: "signedIn", user: owner }, renew: { status: "unreachable" } });
    await store.restore();

    await store.renew();

    expect(store.user).toBe(owner);
    expect(cacheCleared()).toBe(0);
  });

  it("signs out, clears cached data and keeps the reason when a renewal is refused", async () => {
    const { store, cacheCleared } = setup({
      restore: { status: "signedIn", user: owner },
      renew: { status: "signedOut", notice: "Your session ended. Please sign in again." },
    });
    await store.restore();

    await store.renew();

    expect(store.getSnapshot()).toEqual({
      status: "signedOut",
      user: null,
      notice: "Your session ended. Please sign in again.",
    });
    expect(cacheCleared()).toBe(1);
  });

  it("tells listeners about every change", async () => {
    const { store } = setup({ restore: { status: "signedIn", user: owner } });
    let notified = 0;
    store.subscribe(() => notified++);

    await store.restore();
    await store.signOut();

    expect(notified).toBe(2);
    expect(store.user).toBeNull();
  });

  it("signs out on the server, forgets the user and clears cached data", async () => {
    const { store, calls, cacheCleared } = setup({ restore: { status: "signedIn", user: owner } });
    await store.restore();

    await store.signOut();

    expect(calls).toEqual(["signOut"]);
    expect(store.getSnapshot()).toEqual({ status: "signedOut", user: null, notice: null });
    expect(cacheCleared()).toBe(1);
  });

  it("clears a previous notice on sign-in", async () => {
    const { store } = setup({ restore: { status: "signedOut", notice: "Your session ended. Please sign in again." } });
    await store.restore();

    await store.signIn({ email: "owner@test.com", password: "pw" });

    expect(store.getSnapshot()).toEqual({ status: "signedIn", user: owner, notice: null });
  });

  it("replaces the user after a profile or password change", async () => {
    const { store } = setup({ restore: { status: "signedIn", user: { ...owner, mustChangePassword: true } } });
    await store.restore();

    store.setUser(owner);

    expect(store.user?.mustChangePassword).toBe(false);
  });
});

describe("the temporary password", () => {
  const newOwner = { ...owner, mustChangePassword: true } as AuthUser;
  const signInNewOwner = async () => {
    const { store } = setup({ signIn: { status: "signedIn", user: newOwner } });
    await store.signIn({ email: "new.owner@footconnect.local", password: "Temp-1234" });
    return store;
  };

  it("keeps the password of a must-change sign-in in memory", async () => {
    expect((await signInNewOwner()).temporaryPassword).toBe("Temp-1234");
  });

  it("never keeps the password of a normal sign-in", async () => {
    const { store } = setup({});
    await store.signIn({ email: "owner@footconnect.local", password: "password123" });
    expect(store.temporaryPassword).toBeNull();
  });

  it("forgets the temporary password once the password is changed", async () => {
    const store = await signInNewOwner();
    store.setUser(owner);
    expect(store.temporaryPassword).toBeNull();
  });

  it("forgets the temporary password when a renewal signs the owner out", async () => {
    const { store } = setup({ signIn: { status: "signedIn", user: newOwner }, renew: { status: "signedOut", notice: "Your session ended." } });
    await store.signIn({ email: "new.owner@footconnect.local", password: "Temp-1234" });
    await store.renew();
    expect(store.temporaryPassword).toBeNull();
  });

  it("forgets the temporary password on sign-out", async () => {
    const store = await signInNewOwner();
    await store.signOut();
    expect(store.temporaryPassword).toBeNull();
  });
});
