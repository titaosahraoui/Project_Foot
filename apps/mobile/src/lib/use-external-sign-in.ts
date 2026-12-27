import * as React from "react";
import { AccessibilityInfo, Platform } from "react-native";
import type { MobilePlatform } from "@footconnect/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { haptics } from "@/components/stadium";
import { api, apiBaseUrl, playerSession } from "./api";
import { appleSheet } from "./apple-sheet";
import {
  externalSignInProblem,
  isMethodOff,
  methodState,
  requestCredential,
  startSignIn,
  WRONG_APP_TITLE,
  type Credential,
  type MethodState,
  type PendingSignIn,
  type Provider,
  type SignInSheet,
} from "./external-sign-in";
import { googleSheet } from "./google-sheet";
import { isGone } from "./notification-center";
import { queryKeys } from "./query-keys";

const SHEETS: Record<Provider, SignInSheet> = { google: googleSheet, apple: appleSheet };

/** The web preview stands in for an iPhone, which shows both buttons. */
export const phonePlatform: MobilePlatform = Platform.OS === "android" ? "android" : "ios";

/** Apple first, as Apple asks of iPhone apps. Android has Google only. */
export const PROVIDERS: readonly Provider[] = phonePlatform === "ios" ? ["apple", "google"] : ["google"];

export function useMethodStates(): Record<Provider, MethodState> {
  // An API from before Google and Apple answers 404: both are off.
  const methods = useQuery({
    queryKey: queryKeys.signInMethods,
    queryFn: () => api.getSignInMethods(),
    retry: (failures, error) => failures < 2 && !isGone(error),
  });
  const [canOpen, setCanOpen] = React.useState<Partial<Record<Provider, boolean>>>({});
  React.useEffect(() => {
    for (const provider of PROVIDERS) {
      void SHEETS[provider]
        .canOpen()
        .catch(() => false)
        .then((can) => setCanOpen((all) => ({ ...all, [provider]: can })));
    }
  }, []);

  const off = { google: false, apple: false };
  const known = methods.data ?? (isGone(methods.error) ? { ios: off, android: off } : undefined);
  const state = (provider: Provider) =>
    methodState({
      provider,
      platform: phonePlatform,
      canOpen: canOpen[provider],
      methods: known,
      unreachable: methods.isError,
    });
  return { google: state("google"), apple: state("apple") };
}

export type SignInProblem = ReturnType<typeof externalSignInProblem>;

/**
 * Android reads the live region that holds the problem. iOS needs an explicit announcement, once per
 * failed attempt.
 */
export function announceProblem({ message, wrongApp }: SignInProblem) {
  if (Platform.OS !== "ios") return;
  AccessibilityInfo.announceForAccessibilityWithOptions(wrongApp ? `${WRONG_APP_TITLE}. ${message}` : message, {
    queue: true,
  });
}

/** False once the Player has left the page: no sheet or page may open for it any more. */
function useHere() {
  const here = React.useRef(true);
  React.useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  return here;
}

/**
 * For a Player who is signed in: opens Google's or Apple's sheet and returns what it gives. Null if
 * they closed it, or left the page.
 */
export function useAskProvider(): (provider: Provider) => Promise<Credential | null> {
  const here = useHere();
  return async (provider) => {
    const sheet = SHEETS[provider];
    const open = async (nonce: string) => (here.current ? sheet.open(nonce) : null);
    const credential = await requestCredential(api, provider, { ...sheet, open });
    return here.current ? credential : null;
  };
}

/** Runs a Google or Apple button: its sheet, then the session, a question for the Player or a problem. */
export function useStartSignIn({
  onStart,
  onPending,
  onProblem,
}: {
  onStart: () => void;
  onPending: (pending: PendingSignIn) => void;
  onProblem: (problem: SignInProblem) => void;
}) {
  const queryClient = useQueryClient();
  const [running, setRunning] = React.useState<Provider | null>(null);
  const here = useHere();

  async function start(provider: Provider) {
    if (running) return;
    setRunning(provider);
    onStart();
    const sheet = SHEETS[provider];
    const open = async (nonce: string) => (here.current ? sheet.open(nonce) : null);
    try {
      const outcome = await startSignIn(playerSession, provider, { ...sheet, open }, phonePlatform);
      if (outcome.kind === "done") haptics.success();
      if (outcome.kind === "pending" && here.current) onPending(outcome.pending);
    } catch (error) {
      if (!here.current) return;
      if (isMethodOff(error)) void queryClient.invalidateQueries({ queryKey: queryKeys.signInMethods });
      onProblem(externalSignInProblem(error, apiBaseUrl));
    } finally {
      setRunning(null);
    }
  }

  return { running, start };
}
