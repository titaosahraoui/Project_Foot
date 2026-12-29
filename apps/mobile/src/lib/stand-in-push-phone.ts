import { Alert, Platform } from "react-native";
import type { Permission } from "./my-location";
import type { PushPhone } from "./push";

/**
 * Stands in for the phone in the local world, where Expo Go can't receive pushes. It shows a prompt
 * like the phone's and gives a made-up address, so the offer and Profile can be checked. Its answer
 * lasts until the app reloads. No push arrives.
 */
export function standInPushPhone(): PushPhone {
  let permission: Permission = { granted: false, canAskAgain: true };
  const address = `ExponentPushToken[stand-in-${Math.random().toString(36).slice(2)}]`;
  const nothing = () => () => undefined;

  return {
    permission: async () => permission,
    ask: () =>
      new Promise((resolve) => {
        const answer = (granted: boolean) => () => {
          // Like an iPhone, which asks once.
          permission = { granted, canAskAgain: granted };
          resolve(permission);
        };
        // The browser has no `Alert`.
        if (Platform.OS === "web") return answer(true)();
        Alert.alert(
          "“FootConnect” Would Like to Send You Notifications",
          "This prompt is the local world's own. No push arrives in Expo Go.",
          [
            { text: "Don't Allow", onPress: answer(false) },
            { text: "Allow", onPress: answer(true) },
          ],
          { cancelable: false },
        );
      }),
    address: async () => address,
    onNewAddress: nothing,
    stop: async () => undefined,
    setBadge: async () => undefined,
    onArrived: nothing,
    onOpened: nothing,
  };
}
