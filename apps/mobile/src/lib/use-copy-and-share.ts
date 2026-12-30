import * as Clipboard from "expo-clipboard";
import * as React from "react";
import { AccessibilityInfo, Platform, Share } from "react-native";

export interface CopyStatus {
  text: string;
  failed: boolean;
}

/** Copies or shares a text, and says how it went: show `status` in a `CopyStatusLine`. `noun` is "code" or "link". */
export function useCopyAndShare(noun: string) {
  const [status, setStatus] = React.useState<CopyStatus | null>(null);
  const say = (text: string, failed = false) => {
    setStatus({ text, failed });
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  };

  const copy = async (text: string) => {
    const copied = await Clipboard.setStringAsync(text).catch(() => false);
    if (copied) say(`${noun.charAt(0).toUpperCase()}${noun.slice(1)} copied.`);
    else say(`Couldn't copy the ${noun}. Try again.`, true);
  };
  const share = async (message: string) => {
    setStatus(null);
    try {
      await Share.share({ message });
    } catch (error) {
      // A browser reports closing its share sheet as an error.
      if (error instanceof Error && error.name === "AbortError") return;
      say(`Couldn't open sharing. Copy the ${noun} instead.`, true);
    }
  };

  return { status, say, copy, share };
}
