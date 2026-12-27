/**
 * The signed-in Player's Sign-in methods: how they confirm that it's them, and what each row says.
 * No React, no API calls.
 */

import type { MobilePlatform, MySignInMethods, SignInMethod, SignInProof } from "@footconnect/shared";
import { PROVIDER_NAMES, type Credential, type MethodState, type Provider } from "./external-sign-in";

export const METHOD_NAMES: Readonly<Record<SignInMethod, string>> = { ...PROVIDER_NAMES, password: "Password" };

const METHODS: readonly SignInMethod[] = ["apple", "google", "password"];

/** What an API from before Google and Apple stands for. */
export const PASSWORD_ONLY: MySignInMethods = { password: true, google: false, apple: false, canAddPassword: false };

/**
 * How the Player confirms a change to their account: the password if they have one, or else a fresh
 * sign-in. `checking` until the phone has said what it can open, and null when it can open none of theirs.
 */
export function howToConfirm(
  mine: MySignInMethods,
  states: Readonly<Record<Provider, MethodState>>,
): "password" | Provider | "checking" | null {
  if (mine.password) return "password";
  const connected = (["apple", "google"] as const).filter((provider) => mine[provider]);
  const ready = connected.find((provider) => states[provider] === "ready");
  if (ready) return ready;
  return connected.some((provider) => states[provider] === "checking") ? "checking" : null;
}

/** For a Player whose only methods this phone can't open. */
export const CANT_CONFIRM =
  "To show it's you, sign in with Google or Apple on a phone where that works. It isn't available on this one.";

/** A sign-in as proof that it's the Player. */
export function toProof({ provider, identityToken }: Credential, platform: MobilePlatform): SignInProof {
  return { provider, identityToken, platform };
}

export interface MethodRow {
  method: SignInMethod;
  /** Under the name: whether it's connected, or why it can't be added. */
  status: string;
  action: "add" | "remove" | null;
}

/** One row for each method this phone offers, and each one the account has. */
export function methodRows(
  mine: MySignInMethods,
  states: Readonly<Record<Provider, MethodState>>,
  offered: readonly Provider[],
): MethodRow[] {
  const isLast = METHODS.filter((method) => mine[method]).length === 1;
  return METHODS.flatMap((method): MethodRow[] => {
    if (mine[method]) {
      return [
        isLast
          ? { method, status: "Your only way to sign in", action: null }
          : { method, status: method === "password" ? "Added" : "Connected", action: "remove" },
      ];
    }
    if (method === "password") {
      return [
        mine.canAddPassword
          ? { method, status: "Not added", action: "add" }
          : { method, status: "Not possible while Apple hides your email", action: null },
      ];
    }
    if (!offered.includes(method)) return [];
    if (states[method] === "soon") return [{ method, status: "Coming soon", action: null }];
    return [{ method, status: "Not connected", action: states[method] === "ready" ? "add" : null }];
  });
}

/** What the Player signs in with once this method is gone: "Google", or "Apple or your password". */
export function whatIsLeft(mine: MySignInMethods, removed: SignInMethod): string {
  return METHODS.filter((method) => method !== removed && mine[method])
    .map((method) => (method === "password" ? "your password" : METHOD_NAMES[method]))
    .join(" or ");
}
