import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import { crestColors } from "../../lib/crest";
import { FONT } from "../../theme/font-names";

/** The white YOU tag on your Team's row, plinth and pinned row. Never lime. Read as part of its row. */
export function YouTag() {
  return (
    <View aria-hidden style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.textPrimary }}>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 1, color: colors.bgBase }}>
        YOU
      </Text>
    </View>
  );
}

/** Your row's band and left edge, in your crest's colour rather than lime. */
export function youBand(teamId: string): { backgroundColor: string; borderLeftColor: string; borderLeftWidth: number } {
  const [top] = crestColors(teamId);
  return { backgroundColor: `${top}40`, borderLeftColor: top, borderLeftWidth: 4 };
}
