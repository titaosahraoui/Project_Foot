import { isRunningInExpoGo } from "expo";
import { Platform } from "react-native";
import { expoPushPhone } from "./expo-push-phone";
import type { PushPhone } from "./push";
import { standInPushPhone } from "./stand-in-push-phone";

/**
 * The phone's pushes, or null where the app can't have any. expo-notifications throws as soon as it's
 * loaded in Expo Go on Android, so nothing imports it at the top of a file, and Expo Go never loads it.
 */
function choosePhone(): PushPhone | null {
  if (Platform.OS === "web" || isRunningInExpoGo()) {
    // Only `pnpm local-world` sets this.
    return process.env.EXPO_PUBLIC_PUSH_STAND_IN === "true" ? standInPushPhone() : null;
  }
  return expoPushPhone(require("expo-notifications") as typeof import("expo-notifications"));
}

export const pushPhone = choosePhone();
