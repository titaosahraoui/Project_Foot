import { Crest, PressBounce, SpringIn, haptics } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors, stadium } from "@footconnect/ui";
import { Minus, Plus } from "lucide-react-native";
import * as React from "react";
import { Text, TextInput, View } from "react-native";
import { MAX_SCORE, parseScoreText } from "../../lib/match-forms";
import { FONT } from "../../theme/font-names";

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
 * pad opens) and − and + under it. Each change springs the number with a haptic tick. `of` is
 * "penalties" for the shootout, under the goals, which goes without the crest.
 */
function ScoreField({
  team,
  of = "score",
  value,
  onChange,
}: {
  team: { id: string; name: string };
  of?: "score" | "penalties";
  value: number;
  onChange: (value: number) => void;
}) {
  const labelId = `${of}-${team.id}`;
  const label = `${team.name} ${of}`;
  const one = of === "score" ? "goal" : "penalty";
  const set = (next: number) => {
    const clamped = Math.min(MAX_SCORE, Math.max(0, next));
    if (clamped === value) return;
    haptics.tick();
    onChange(clamped);
  };
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 10 }}>
      {of === "score" ? <Crest teamId={team.id} name={team.name} size={52} /> : null}
      <Text nativeID={labelId} accessibilityLabel={label} numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 15, lineHeight: 19, color: colors.textPrimary, textAlign: "center" }}>
        {team.name}
      </Text>
      <SpringIn trigger={String(value)} style={{ alignSelf: "center" }}>
        <TextInput
          value={String(value)}
          onChangeText={(text) => set(parseScoreText(text))}
          keyboardType="number-pad"
          inputMode="numeric"
          selectTextOnFocus
          maxLength={2}
          accessibilityLabel={label}
          aria-labelledby={labelId}
          allowFontScaling={false}
          style={{
            width: 104,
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
        <Step icon={Minus} label={`One ${one} fewer for ${team.name}`} disabled={value <= 0} onPress={() => set(value - 1)} />
        <Step icon={Plus} label={`One ${one} more for ${team.name}`} disabled={value >= MAX_SCORE} onPress={() => set(value + 1)} />
      </View>
    </View>
  );
}

export { ScoreField };
