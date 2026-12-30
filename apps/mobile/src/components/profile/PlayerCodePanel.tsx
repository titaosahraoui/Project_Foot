import { CopyStatusLine } from "@/components/screen";
import { Button, Panel } from "@/components/stadium";
import { formatPlayerCode } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Copy, Share2 } from "lucide-react-native";
import { Text, View } from "react-native";
import { useCopyAndShare } from "../../lib/use-copy-and-share";
import { FONT } from "../../theme/font-names";

/** Your Player code, big, with Copy and Share. A screen reader spells it out. */
export function PlayerCodePanel({ playerCode }: { playerCode: string }) {
  const code = formatPlayerCode(playerCode);
  const { status, copy, share } = useCopyAndShare("code");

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
        <Button variant="outline" label="Copy" icon={Copy} accessibilityLabel="Copy your Player code" onPress={() => void copy(code)} style={{ flex: 1 }} />
        <Button
          variant="outline"
          label="Share"
          icon={Share2}
          accessibilityLabel="Share your Player code"
          onPress={() => void share(`My Player code on FootConnect is ${code}. Use it to invite me to your Team.`)}
          style={{ flex: 1 }}
        />
      </View>
      <CopyStatusLine status={status} />
    </Panel>
  );
}
