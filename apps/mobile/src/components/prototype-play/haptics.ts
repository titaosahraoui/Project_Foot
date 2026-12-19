/** PROTOTYPE: the success haptic, for an accepted challenge, a sent score and a sent challenge. */
import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

export function success() {
  if (Platform.OS === "web") return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}
