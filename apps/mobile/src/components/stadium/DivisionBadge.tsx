import { divisionName, type DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { divisionLabel, divisionMark } from "../../lib/division-mark";
import { FONT } from "../../theme/font-names";
import { BadgeArt } from "../prototype-badges/BadgeArt";
import { useBadgeVariant } from "../prototype-badges/variant";

/** The word's size in points. */
const WORD = { sm: 12, md: 14 } as const;

/** The shape: chevrons, on a solid plate from the fourth Division up. Decorative beside its word. */
function Mark({ level, size }: { level: DivisionLevel; size: number }) {
  const { chevrons, plate, color } = divisionMark(level);
  const [left, right, rise, gap] = plate ? [6, 14, 3, 3.4] : [3, 17, 5, 5];
  // The group of chevrons sits centred in the 20 by 20 box, the lowest one first.
  const lowest = 10 + rise / 2 + ((chevrons - 1) * gap) / 2;
  return (
    <Svg aria-hidden width={size} height={size} viewBox="0 0 20 20">
      {plate ? <Path d="M10 0.5 L18.5 5.2 V14.8 L10 19.5 L1.5 14.8 V5.2 Z" fill={color} /> : null}
      {Array.from({ length: chevrons }, (_, i) => {
        const y = lowest - i * gap;
        return (
          <Path
            key={i}
            d={`M${left} ${y} L10 ${y - rise} L${right} ${y}`}
            fill="none"
            stroke={plate ? colors.bgBase : color}
            strokeWidth={plate ? 1.9 : 2.6}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      })}
    </Svg>
  );
}

/**
 * A Division as a shape with its word, for a Player or a Team. The shape carries the level and the
 * colour only follows; it is never lime. One item for a screen reader. The shape is a placeholder.
 *
 * `size` is "sm" beside a number in a row, "md" in a hero. A player card passes the word's size in
 * points instead: its type scales with the pitch, not with the phone's text size.
 */
export function DivisionBadge({ level, size = "sm" }: { level: DivisionLevel; size?: "sm" | "md" | number }) {
  const onCard = typeof size === "number";
  const fontSize = onCard ? size : WORD[size];
  const { variant } = useBadgeVariant(); // PROTOTYPE: follows the switcher
  return (
    <View
      accessible
      accessibilityLabel={divisionLabel(level)}
      style={{ flexDirection: "row", alignItems: "center", gap: fontSize * 0.35 }}
    >
      {variant === "0" ? <Mark level={level} size={fontSize * 1.2} /> : <BadgeArt direction={variant} level={level} size={fontSize * 1.45} />}
      <Text
        allowFontScaling={!onCard}
        numberOfLines={1}
        style={{ fontFamily: onCard ? FONT.heading : FONT.sansSemibold, fontSize, color: colors.textPrimary }}
      >
        {divisionName(level)}
      </Text>
    </View>
  );
}
