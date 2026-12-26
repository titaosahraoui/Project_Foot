import { Icon } from "@/components/ui/icon";
import { Button, raisedSurface } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import { MapPin } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/**
 * Shown while you have chosen no cities: an icon, a title and a sentence with room to wrap, then the
 * screen's lime "Choose your cities". Edit profile steps down to an outline button meanwhile.
 */
export function CitiesCallout({ onChoose }: { onChoose: () => void }) {
  return (
    <View style={[raisedSurface, { padding: 16, gap: 14 }]}>
      <View accessible style={{ flexDirection: "row", gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.surfaceContainerHigh }}>
          <Icon as={MapPin} aria-hidden color={colors.textPrimary} size={20} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>
            Where do you play?
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>
            Choose the cities you play in, so your Teams can look for opponents there.
          </Text>
        </View>
      </View>
      <Button variant="lime" label="Choose your cities" icon={MapPin} onPress={onChoose} />
    </View>
  );
}
