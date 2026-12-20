import { Entrance, Panel } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors } from "@footconnect/ui";
import { CircleCheck } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/**
 * The "Challenge accepted" moment after you accept: a card that slides in and says who books
 * the Pitch, by when. The page fires the success haptic and announces it.
 */
function AcceptedMoment({ whoBooks }: { whoBooks: string }) {
  return (
    <Entrance>
      <Panel style={{ borderColor: colors.win }}>
        <View accessible accessibilityLabel={`Challenge accepted. ${whoBooks}`} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
          <Icon as={CircleCheck} aria-hidden color={colors.win} size={30} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontFamily: FONT.heading, fontSize: 24, textTransform: "uppercase", color: colors.textPrimary }}>
              Challenge accepted
            </Text>
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{whoBooks}</Text>
          </View>
        </View>
      </Panel>
    </Entrance>
  );
}

export { AcceptedMoment };
