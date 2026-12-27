import { Button, Panel } from "@/components/stadium";
import { formatPlayerCode } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as Clipboard from "expo-clipboard";
import { Copy, Share2 } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, Platform, Share, Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/** Your Player code, big, with Copy and Share. A screen reader spells it out. */
export function PlayerCodePanel({ playerCode }: { playerCode: string }) {
  const code = formatPlayerCode(playerCode);
  const [status, setStatus] = React.useState<{ text: string; failed: boolean } | null>(null);
  const say = (text: string, failed = false) => {
    setStatus({ text, failed });
    if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });
  };

  const copy = async () => {
    const copied = await Clipboard.setStringAsync(code).catch(() => false);
    if (copied) say("Code copied.");
    else say("Couldn't copy the code. Try again.", true);
  };
  const share = async () => {
    setStatus(null);
    try {
      await Share.share({ message: `My Player code on FootConnect is ${code}. Use it to invite me to your Team.` });
    } catch (error) {
      // A browser reports closing its share sheet as an error.
      if (error instanceof Error && error.name === "AbortError") return;
      say("Couldn't open sharing. Copy the code instead.", true);
    }
  };

  return (
    <Panel title="Player code">
      <View style={{ gap: 4 }}>
        <Text
          accessibilityLabel={`Your Player code: ${playerCode.split("").join(" ")}`}
          style={{ fontFamily: FONT.heading, fontSize: 40, letterSpacing: 2, color: colors.textPrimary }}
        >
          {code}
        </Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
          Give it to a Captain, who can use it to invite you to their Team.
        </Text>
      </View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Button variant="outline" label="Copy" icon={Copy} accessibilityLabel="Copy your Player code" onPress={() => void copy()} style={{ flex: 1 }} />
        <Button variant="outline" label="Share" icon={Share2} accessibilityLabel="Share your Player code" onPress={() => void share()} style={{ flex: 1 }} />
      </View>
      {/* The live region stays mounted; while empty it gives back the gap above it. */}
      <View accessibilityLiveRegion="polite" collapsable={false} style={status ? undefined : { marginTop: -14 }}>
        {status ? (
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: status.failed ? colors.alert : colors.success }}>{status.text}</Text>
        ) : null}
      </View>
    </Panel>
  );
}
