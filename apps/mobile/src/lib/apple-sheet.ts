import * as AppleAuthentication from "expo-apple-authentication";
import { DISPLAY_NAME_MAX_LENGTH } from "@footconnect/shared";
import type { SignInSheet } from "./external-sign-in";

/** Sign in with Apple, on iPhone only. It works in Expo Go too, where Apple signs in to Expo Go itself. */
export const appleSheet: SignInSheet = {
  canOpen: () => AppleAuthentication.isAvailableAsync(),
  async open(nonce) {
    try {
      const { FULL_NAME, EMAIL } = AppleAuthentication.AppleAuthenticationScope;
      const result = await AppleAuthentication.signInAsync({ requestedScopes: [FULL_NAME, EMAIL], nonce });
      if (!result.identityToken || !result.authorizationCode) throw new Error("Apple gave no token");
      const { givenName, familyName } = result.fullName ?? {};
      const name = [givenName, familyName].filter(Boolean).join(" ").slice(0, DISPLAY_NAME_MAX_LENGTH).trim();
      return {
        provider: "apple",
        identityToken: result.identityToken,
        authorizationCode: result.authorizationCode,
        email: result.email,
        displayName: name || undefined,
      };
    } catch (error) {
      if ((error as { code?: string }).code === "ERR_REQUEST_CANCELED") return null;
      throw error;
    }
  },
};
