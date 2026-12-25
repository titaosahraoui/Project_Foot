import * as Haptics from "expo-haptics";
import { AccessibilityInfo, Platform } from "react-native";
import { runHaptic } from "../../lib/motion-rules";

/*
 * Haptics fire only where the design calls for them: tab switches, a lime button that has no
 * result to wait for, and the success of a command (Sign in, Accept, Send challenge, Send
 * Booking request, Submit the score, Save Lineup), and the panels landing in a Promotion. With
 * Reduce Motion on they do nothing. They are silent on web and when the phone refuses.
 */

let reduceMotion = false;
if (Platform.OS !== "web") {
  AccessibilityInfo.isReduceMotionEnabled()
    .then((on) => {
      reduceMotion = on;
    })
    .catch(() => undefined);
  AccessibilityInfo.addEventListener("reduceMotionChanged", (on) => {
    reduceMotion = on;
  });
}

function run(fn: () => Promise<void>) {
  if (Platform.OS === "web") return;
  runHaptic(reduceMotion, () => {
    fn().catch(() => undefined);
  });
}

/** A light tick: switching tabs. */
export function tick() {
  run(() => Haptics.selectionAsync());
}

/** A soft tap: the lime button when it is a command that has no result to wait for. */
export function tap() {
  run(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
}

/** The success haptic: a command completed. */
export function success() {
  run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
}
