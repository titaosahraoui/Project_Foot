import * as Haptics from "expo-haptics";
import { Platform } from "react-native";

/*
 * Haptics fire only where the design calls for them: tab switches, the lime button, Accept, Send
 * challenge, Send Booking request, Submit the score, Save Lineup and Sign in. Reduce Motion is
 * about movement, so it doesn't silence them. All are silent on web and when the phone refuses.
 */

function run(fn: () => Promise<void>) {
  if (Platform.OS === "web") return;
  fn().catch(() => undefined);
}

/** A light tick: switching tabs. */
export function tick() {
  run(() => Haptics.selectionAsync());
}

/** A soft tap: the lime button and other primary commands as they are pressed. */
export function tap() {
  run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

/** The success haptic: a command completed. */
export function success() {
  run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}
