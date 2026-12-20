import { Crest, PressBounce, SpringIn, haptics } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors, stadium } from "@footconnect/ui";
import { Minus, Plus } from "lucide-react-native";
import * as React from "react";
import { Text, TextInput, View } from "react-native";
import { parseScoreText } from "../../lib/match-forms";
import { FONT } from "../../theme/font-names";

const MAX = 99;

function Step({ icon, label, disabled, onPress }: { icon: typeof Minus; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: "center",
        justifyContent: "center",
        borderWidth: 1,
        borderColor: colors.borderStrong,
        backgroundColor: stadium.fillFaint,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon as={icon} aria-hidden color={colors.textPrimary} size={20} />
    </PressBounce>
  );
}

/**
 * One Team's goals on the score sheet: its crest and name, a big number you can type (the number
 * pad opens) and − and + under it. Each change springs the number with a haptic tick.
 */
function ScoreField({
  team,
  value,
  onChange,
}: {
  team: { id: string; name: string };
  value: number;
  onChange: (value: number) => void;
}) {
  const set = (next: number) => {
    const clamped = Math.min(MAX, Math.max(0, next));
    if (clamped === value) return;
    haptics.tick();
    onChange(clamped);
  };
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 10 }}>
      <Crest teamId={team.id} name={team.name} size={52} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 15, lineHeight: 19, color: colors.textPrimary, textAlign: "center" }}>
        {team.name}
      </Text>
      <SpringIn trigger={String(value)}>
        <TextInput
          value={String(value)}
          onChangeText={(text) => set(parseScoreText(text))}
          keyboardType="number-pad"
          inputMode="numeric"
          selectTextOnFocus
          maxLength={2}
          accessibilityLabel={`${team.name} score`}
          aria-label={`${team.name} score`}
          allowFontScaling={false}
          style={{
            minWidth: 96,
            paddingVertical: 4,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: colors.borderDefault,
            backgroundColor: colors.surfaceContainerHigh,
            textAlign: "center",
            fontFamily: FONT.heading,
            fontSize: 64,
            lineHeight: 72,
            color: colors.textPrimary,
          }}
        />
      </SpringIn>
      <View style={{ flexDirection: "row", gap: 14 }}>
        <Step icon={Minus} label={`One goal fewer for ${team.name}`} disabled={value <= 0} onPress={() => set(value - 1)} />
        <Step icon={Plus} label={`One goal more for ${team.name}`} disabled={value >= MAX} onPress={() => set(value + 1)} />
      </View>
    </View>
  );
}

export { ScoreField };
