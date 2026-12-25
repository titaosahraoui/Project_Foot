import { DivisionBall, Eyebrow, Panel, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { Play } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import type { MatchDivisionLine } from "../../lib/promotion-words";
import { FONT } from "../../theme/font-names";

/**
 * What a verified match did to the viewer's own Division: "Promoted to Gold" or "You start in
 * Gold", which replay the moment, or "Down to Silver", which has nothing to play. One item for a
 * screen reader.
 */
export function DivisionLine({ line, onReplay }: { line: MatchDivisionLine; onReplay: () => void }) {
  const row = (
    <Panel style={{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 }}>
      <DivisionBall level={line.division} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <Eyebrow>Your Division</Eyebrow>
        <Text style={{ fontFamily: FONT.sansBold, fontSize: 16, color: colors.textPrimary }}>{line.words}</Text>
      </View>
      {line.replay ? <Icon as={Play} aria-hidden color={colors.textSecondary} size={18} /> : null}
    </Panel>
  );
  if (!line.replay) {
    return (
      <View accessible accessibilityLabel={line.words}>
        {row}
      </View>
    );
  }
  return (
    <PressBounce role="button" accessibilityLabel={line.words} accessibilityHint="Plays the moment again" onPress={onReplay} scaleTo={0.98}>
      {row}
    </PressBounce>
  );
}
