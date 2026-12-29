import { Switch } from "@/components/ui/switch";
import type { PushGroup, PushSwitches as Switches } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Pressable, Text, View } from "react-native";
import { PUSH_GROUPS } from "../../lib/push";
import { FONT } from "../../theme/font-names";

/** The three switches. Each whole row is one switch to touch, and to a screen reader. */
export function PushSwitches({
  switches,
  disabled,
  onChange,
}: {
  switches: Switches;
  disabled: boolean;
  onChange: (group: PushGroup, on: boolean) => void;
}) {
  return PUSH_GROUPS.map(({ group, title, detail }) => {
    const on = switches[group];
    return (
      <Pressable
        key={group}
        accessibilityRole="switch"
        accessibilityLabel={`${title}. ${detail}`}
        accessibilityState={{ checked: on, disabled }}
        disabled={disabled}
        onPress={() => onChange(group, !on)}
        style={{ flexDirection: "row", alignItems: "center", gap: 14, minHeight: 48, opacity: disabled ? 0.5 : 1 }}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{title}</Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, lineHeight: 19, color: colors.textSecondary }}>{detail}</Text>
        </View>
        <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
          <Switch checked={on} onCheckedChange={() => undefined} />
        </View>
      </Pressable>
    );
  });
}
