import { Icon } from "@/components/ui/icon";
import { Button, raisedSurface } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import { MapPin } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/**
 * Shown while you have no area: an icon, a title and a sentence with room to wrap, then the
 * screen's lime "Add your area". Edit profile steps down to an outline button meanwhile.
 */
export function AreaCallout({ onAdd }: { onAdd: () => void }) {
  return (
    <View style={[raisedSurface, { padding: 16, gap: 14 }]}>
      <View accessible style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceContainerHigh }}>
          <Icon as={MapPin} aria-hidden color={colors.textPrimary} size={20} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>
            Add your area
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
            Opponents are matched by distance, so your Teams need to know where you play.
          </Text>
        </View>
      </View>
      <Button variant="lime" label="Add your area" icon={MapPin} onPress={onAdd} />
    </View>
  );
}
