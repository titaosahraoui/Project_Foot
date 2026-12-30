import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import type { CopyStatus } from "../../lib/use-copy-and-share";
import { FONT } from "../../theme/font-names";

/** How a copy or share went. The live region stays mounted; while empty it gives back the panel's gap above it. */
export function CopyStatusLine({ status }: { status: CopyStatus | null }) {
  return (
    <View accessibilityLiveRegion="polite" collapsable={false} style={status ? undefined : { marginTop: -14 }}>
      {status ? (
        <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: status.failed ? colors.alert : colors.success }}>{status.text}</Text>
      ) : null}
    </View>
  );
}
