import { PUSH_QUIET_CHANNEL_ID } from "@footconnect/shared";
import Constants from "expo-constants";
import { Platform } from "react-native";
import type { PushPhone } from "./push";

type Library = typeof import("expo-notifications");

/** Named in app.json too, where Android looks for the channel of a push that names none. */
const DEFAULT_CHANNEL_ID = "default";

/**
 * Android shows nothing for a channel that doesn't exist, and may refuse its prompt without one. The
 * Player sees these names in the phone's settings. A channel's sound can't change once it exists.
 */
async function createChannels(library: Library) {
  if (Platform.OS !== "android") return;
  const { HIGH, LOW } = library.AndroidImportance;
  await library.setNotificationChannelAsync(DEFAULT_CHANNEL_ID, { name: "Notifications", importance: HIGH });
  await library.setNotificationChannelAsync(PUSH_QUIET_CHANNEL_ID, { name: "At night, without sound", importance: LOW });
}

/** The phone behind push notifications, in a build of our own. */
export function expoPushPhone(library: Library): PushPhone {
  // With the app open, nothing covers the screen: the bell's count says it.
  library.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: true,
    }),
  });

  return {
    async permission() {
      const { granted, canAskAgain } = await library.getPermissionsAsync();
      return { granted, canAskAgain };
    },
    async ask() {
      await createChannels(library);
      const { granted, canAskAgain } = await library.requestPermissionsAsync();
      return { granted, canAskAgain };
    },
    async address() {
      await createChannels(library);
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      return (await library.getExpoPushTokenAsync({ projectId })).data;
    },
    onNewAddress(listener) {
      let known: string | undefined;
      // The library also calls this whenever the app asks for its address, so only a change counts.
      const subscription = library.addPushTokenListener(({ data }) => {
        const changed = known !== undefined && known !== String(data);
        known = String(data);
        if (changed) listener();
      });
      return () => subscription.remove();
    },
    async stop() {
      // The library would otherwise register the phone again by itself at the next launch.
      await library.setAutoServerRegistrationEnabledAsync(false);
      await library.unregisterForNotificationsAsync();
    },
    async setBadge(count) {
      await library.setBadgeCountAsync(count);
    },
    onArrived(listener) {
      const subscription = library.addNotificationReceivedListener(listener);
      return () => subscription.remove();
    },
    onOpened(listener) {
      const seen = new Set<string>();
      // The tap that started the app may come from the listener, from the last response, or from both.
      const open = (response: ReturnType<Library["getLastNotificationResponse"]>) => {
        if (!response || response.actionIdentifier !== library.DEFAULT_ACTION_IDENTIFIER) return;
        const { date, request } = response.notification;
        const tap = `${request.identifier} ${date}`;
        if (seen.has(tap)) return;
        seen.add(tap);
        library.clearLastNotificationResponse();
        listener(request.content.data);
      };
      const subscription = library.addNotificationResponseReceivedListener(open);
      open(library.getLastNotificationResponse());
      return () => subscription.remove();
    },
  };
}
