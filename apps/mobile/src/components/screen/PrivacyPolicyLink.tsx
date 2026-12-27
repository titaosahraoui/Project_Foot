import { Button } from "@/components/stadium";
import * as React from "react";
import { Linking } from "react-native";
import { privacyPolicyUrl } from "../../lib/site-links";

/** Opens the privacy policy in the browser. Shows nothing while the build has no site address. */
export function PrivacyPolicyLink() {
  const url = privacyPolicyUrl(process.env.EXPO_PUBLIC_SITE_URL);
  if (!url) return null;
  return (
    <Button
      variant="plain"
      role="link"
      label="Privacy policy"
      accessibilityHint="Opens in your browser"
      onPress={() => void Linking.openURL(url).catch(() => undefined)}
    />
  );
}
