import { Platform, TurboModuleRegistry } from "react-native";
import { SheetProblem, type SignInSheet } from "./external-sign-in";

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

/**
 * Google's library throws as soon as it's loaded in an app without its native part, such as Expo Go.
 * So nothing imports it at the top of a file: `open` loads it, after `canOpen` has looked for that part.
 * `react-native.config.js` decides which builds have it.
 */
export const googleSheet: SignInSheet = {
  async canOpen() {
    const configured = Platform.OS === "ios" ? webClientId && iosClientId : webClientId;
    return Boolean(configured) && Platform.OS !== "web" && TurboModuleRegistry.get("NitroModules") !== null;
  },
  async open(nonce) {
    const { GoogleOneTapSignIn } =
      require("react-native-nitro-google-signin") as typeof import("react-native-nitro-google-signin");
    GoogleOneTapSignIn.configure({ webClientId: webClientId!, iosClientId, nonce });
    const { type, data } = await GoogleOneTapSignIn.presentExplicitSignIn();
    if (type === "noSavedCredentialFound") {
      throw new SheetProblem("There's no Google account on this phone. Add one in the phone's settings, then try again.");
    }
    if (!data) return null;
    // FootConnect keeps its own session, so the library needn't remember who signed in.
    void GoogleOneTapSignIn.signOut().catch(() => undefined);
    return { provider: "google", identityToken: data.idToken, email: data.user.email };
  },
};
