import type { PushSettings } from "@footconnect/shared";
import {
  StackActions,
  type NavigationContainerRefWithCurrent,
  type ParamListBase,
} from "@react-navigation/native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AppState } from "react-native";
import * as haptics from "../components/stadium/haptics";
import { api } from "./api";
import { isGone } from "./notification-center";
import { forgetWait, hasWaitStarted } from "./player-activity";
import { addNotNow, mayOffer, NEVER_OFFERED, pushState, type OfferRecord, type PushState } from "./push";
import { watchOpenedPushes } from "./push-opening";
import { pushPhone } from "./push-phone";
import { pushAddress, readOfferRecord, saveOfferRecord } from "./push-storage";
import { queryKeys } from "./query-keys";
import { phonePlatform } from "./use-external-sign-in";
import { useUnreadCount } from "./use-unread-count";

/** An API from before push. */
const NO_PUSH: PushSettings = {
  switches: { challengesAndBookings: true, matchDay: true, results: true, teams: true },
  available: { ios: false, android: false },
};

export function usePushSettings() {
  return useQuery({
    queryKey: queryKeys.pushSettings,
    queryFn: () =>
      api.getPushSettings().catch((error: unknown) => {
        if (isGone(error)) return NO_PUSH;
        throw error;
      }),
    enabled: pushPhone !== null,
  });
}

export function usePushState(): PushState {
  const settings = usePushSettings();
  const permission = useQuery({
    queryKey: queryKeys.pushPermission,
    queryFn: () => pushPhone!.permission(),
    enabled: pushPhone !== null,
  });
  return pushState({
    hasPhone: pushPhone !== null,
    platform: phonePlatform,
    settings: settings.data,
    unreachable: settings.isError,
    permission: permission.data,
  });
}

/** `turnOn` shows the phone's prompt, so call it only from a tap. True once notifications are on. */
export function useTurnOnNotifications(): { asking: boolean; turnOn: () => Promise<boolean> } {
  const queryClient = useQueryClient();
  const [asking, setAsking] = React.useState(false);
  const turnOn = async () => {
    if (!pushPhone || asking) return false;
    setAsking(true);
    const permission = await pushPhone.ask().catch(() => null);
    setAsking(false);
    if (permission) queryClient.setQueryData(queryKeys.pushPermission, permission);
    if (permission?.granted) haptics.success();
    return permission?.granted ?? false;
  };
  return { asking, turnOn };
}

/**
 * `open` as something that may come up by itself, or null while there is nothing to offer. It opens
 * the offer only after an action that started a wait, and once per wait.
 */
export function usePushOffer(userId: string, open: () => void): (() => void) | null {
  const state = usePushState();
  const { data: record } = useQuery({
    queryKey: queryKeys.pushOffer(userId),
    queryFn: () => readOfferRecord(userId),
    enabled: state === "off",
    staleTime: Infinity,
  });
  const offer = React.useCallback(() => {
    if (!mayOffer({ state, waitStarted: hasWaitStarted(), record, now: Date.now() })) return;
    forgetWait();
    open();
  }, [state, record, open]);
  return state === "off" && record ? offer : null;
}

/** Remembers that the Player left the offer without turning notifications on. */
export function useNoteNotNow(userId: string | undefined): () => void {
  const queryClient = useQueryClient();
  return () => {
    if (!userId) return;
    const queryKey = queryKeys.pushOffer(userId);
    const record = addNotNow(queryClient.getQueryData<OfferRecord>(queryKey) ?? NEVER_OFFERED, Date.now());
    queryClient.setQueryData(queryKey, record);
    void saveOfferRecord(userId, record).catch(() => undefined);
  };
}

/** Registers again this long after the last time, when the Player comes back to the app. */
const REGISTERED_FOR_MS = 60 * 60 * 1000;

async function registerPhone(): Promise<string> {
  const token = await pushPhone!.address();
  // Kept before it is sent: signing out must remove it even if the answer never came.
  await pushAddress.save(token);
  await api.registerPushDevice({ token, platform: phonePlatform });
  return token;
}

/** While a Player is signed in: keeps the phone registered, and the counts right on the bell and the icon. */
export function usePhonePushes(userId: string) {
  const queryClient = useQueryClient();
  const isOn = usePushState() === "on";

  useQuery({
    queryKey: queryKeys.pushRegistration(userId),
    queryFn: registerPhone,
    enabled: isOn,
    staleTime: REGISTERED_FOR_MS,
  });

  const { data: unread, dataUpdatedAt } = useUnreadCount();
  React.useEffect(() => {
    if (isOn && unread !== undefined) void pushPhone?.setBadge(unread).catch(() => undefined);
    // A push changes the icon's count by itself, so every answer sets it again.
  }, [isOn, unread, dataUpdatedAt]);

  React.useEffect(() => {
    if (!pushPhone) return;
    const stopArrivals = pushPhone.onArrived(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    });
    const stopAddresses = pushPhone.onNewAddress(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.pushRegistration(userId) });
    });
    let wasAway = false;
    const app = AppState.addEventListener("change", (state) => {
      if (state === "background") wasAway = true;
      if (state !== "active" || !wasAway) return;
      wasAway = false;
      // The Player may come from the phone's settings, and pushes may have arrived meanwhile.
      void queryClient.invalidateQueries({ queryKey: queryKeys.pushPermission });
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      void queryClient.refetchQueries({ queryKey: queryKeys.pushRegistration(userId), type: "active", stale: true });
    });
    return () => {
      stopArrivals();
      stopAddresses();
      app.remove();
    };
  }, [userId, queryClient]);
}

/** The icon keeps its count while the app is closed, so with nobody signed in it goes. */
export function useClearIcon(signedOut: boolean) {
  React.useEffect(() => {
    if (signedOut) void pushPhone?.setBadge(0).catch(() => undefined);
  }, [signedOut]);
}

/** Opens the pushes the Player taps, also the one that started the app. For as long as the app runs. */
export function useOpenedPushes(
  playerId: string | null,
  navigationRef: NavigationContainerRefWithCurrent<ParamListBase>,
) {
  const queryClient = useQueryClient();
  const watcher = React.useRef<ReturnType<typeof watchOpenedPushes> | null>(null);

  React.useEffect(() => {
    if (!pushPhone) return;
    const opened = watchOpenedPushes(pushPhone.onOpened, {
      front: () => (navigationRef.isReady() ? navigationRef.getCurrentRoute() : undefined),
      // Pushed, never navigated to: another match's page may be in front.
      open: (screen, params) => navigationRef.dispatch(StackActions.push(screen, params)),
      // The one link that names a tab: only Home's stack has the Inbox.
      openInbox: () => navigationRef.navigate("Home", { screen: "Notifications", initial: false }),
      closeSheet: () => navigationRef.goBack(),
      refresh: () => void queryClient.invalidateQueries({ type: "active" }),
      markRead: (id) => {
        const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
        void api.markNotificationRead(id).then(refresh, () => undefined);
      },
    });
    watcher.current = opened;
    const stopPages = navigationRef.addListener("state", opened.changePage);
    return () => {
      watcher.current = null;
      stopPages();
      opened.stop();
    };
  }, [navigationRef, queryClient]);

  React.useEffect(() => watcher.current?.changePlayer(playerId), [playerId]);

  /** For the navigation container's `onReady`: its first page emits no change. */
  return React.useCallback(() => watcher.current?.changePage(), []);
}
