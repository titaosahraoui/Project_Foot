import { PressBounce, raisedSurface } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { GameOption } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Lock } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { formatDzd } from "../../lib/money";
import { FONT } from "../../theme/font-names";
import { ChosenMark } from "./ChosenMark";

/**
 * A Game Option on step 2: the Format, the duration big and the price. The chosen one has a
 * white ring, a check and "Chosen". One too long for the window is greyed, with the reason.
 */
function GameOptionTile({
  option,
  chosen,
  disabledReason,
  onPress,
}: {
  option: GameOption;
  chosen: boolean;
  disabledReason?: string;
  /** Left out for a greyed tile, which can't be chosen. */
  onPress?: () => void;
}) {
  const disabled = disabledReason !== undefined;
  const format = FORMAT_LABEL[option.format];
  const price = formatDzd(option.price.amountMinor);
  const label = [`${format}, ${option.durationMinutes} minutes, ${price}`, disabledReason].filter(Boolean).join(", ");
  return (
    <PressBounce
      role="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: chosen, disabled }}
      aria-checked={chosen}
      disabled={disabled}
      onPress={onPress}
      style={[
        raisedSurface,
        { flex: 1, minWidth: 140, padding: 14, gap: 6, opacity: disabled ? 0.55 : 1 },
        chosen && { borderWidth: 2, borderColor: colors.textPrimary },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textSecondary }}>{format}</Text>
        {chosen ? <ChosenMark /> : null}
        {disabled ? <Icon as={Lock} aria-hidden color={colors.textSecondary} size={14} /> : null}
      </View>
      <Text style={{ fontFamily: FONT.heading, fontSize: 40, lineHeight: 42, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
        {option.durationMinutes}
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textSecondary }}> min</Text>
      </Text>
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{price}</Text>
      {disabledReason ? (
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{disabledReason}</Text>
      ) : null}
    </PressBounce>
  );
}

export { GameOptionTile };
