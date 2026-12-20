import { Panel } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { Shield } from "lucide-react-native";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/** Shown in place of window controls to a Player who isn't the Team's Captain. */
function CaptainOnlyAlert() {
  return (
    <Panel>
      <View
        accessible
        accessibilityLabel="Your Captain runs the windows. You can see your Team's windows. Only the Captain publishes, edits or closes them."
        style={{ flexDirection: "row", gap: 12 }}
      >
        <Icon as={Shield} aria-hidden color={colors.textSecondary} size={20} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>Your Captain runs the windows</Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
            You can see your Team's windows. Only the Captain publishes, edits or closes them.
          </Text>
        </View>
      </View>
    </Panel>
  );
}

export { CaptainOnlyAlert };
