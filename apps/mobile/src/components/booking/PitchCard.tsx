import { Eyebrow, PressBounce, raisedSurface } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { Pitch } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ChevronRight, Lock } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import type { pitchDistance } from "../../lib/booking-flow";
import { formatPitchSurface } from "../../lib/format-pitch";
import { formatDzd } from "../../lib/money";
import { FONT } from "../../theme/font-names";

function BigNumber({ eyebrow, value, unit }: { eyebrow: string; value: string; unit?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <Text style={{ fontFamily: FONT.heading, fontSize: 28, lineHeight: 30, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
        {value}
        {unit ? <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textSecondary }}>{` ${unit}`}</Text> : null}
      </Text>
    </View>
  );
}

/**
 * A Pitch on step 1, and one tap target that moves on: the name and address, the distance
 * from the city centre and the "From" price as big numbers, and the surface. A Pitch with no fitting Game Option stays listed,
 * greyed, with a lock and the reason.
 */
function PitchCard({
  pitch,
  distance,
  fromPriceMinor,
  disabledReason,
  onPress,
}: {
  pitch: Pitch;
  distance: ReturnType<typeof pitchDistance>;
  fromPriceMinor?: number;
  disabledReason?: string;
  onPress: () => void;
}) {
  const disabled = disabledReason !== undefined;
  const surface = formatPitchSurface(pitch.surface);
  const price = fromPriceMinor !== undefined ? formatDzd(fromPriceMinor) : undefined;
  const [priceNumber, priceUnit] = price ? splitPrice(price) : [undefined, undefined];
  const label = [pitch.name, pitch.address, distance.words, price ? `from ${price}` : undefined, surface, disabledReason]
    .filter(Boolean)
    .join(", ");

  return (
    <PressBounce
      role="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[raisedSurface, { padding: 16, gap: 14, opacity: disabled ? 0.55 : 1 }]}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 17, color: colors.textPrimary }}>
            {pitch.name}
          </Text>
          <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{pitch.address}</Text>
        </View>
        {disabled ? null : <Icon as={ChevronRight} aria-hidden color={colors.textSecondary} size={20} />}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 24 }}>
        <BigNumber eyebrow="From city centre" value={distance.value} unit={distance.unit} />
        {priceNumber ? <BigNumber eyebrow="From" value={priceNumber} unit={priceUnit} /> : null}
      </View>
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{surface}</Text>
      {disabledReason ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon as={Lock} aria-hidden color={colors.textSecondary} size={14} />
          <Text style={{ flex: 1, fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>{disabledReason}</Text>
        </View>
      ) : null}
    </PressBounce>
  );
}

/** "4,000 DZD" → ["4,000", "DZD"], so the number is big and the currency small. */
function splitPrice(price: string): [string, string | undefined] {
  const at = price.lastIndexOf(" ");
  return at === -1 ? [price, undefined] : [price.slice(0, at), price.slice(at + 1)];
}

export { PitchCard };
