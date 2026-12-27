import { PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { City } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import { Check } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import type { CityTile } from "../../lib/where-you-play";
import { FONT } from "../../theme/font-names";

/**
 * The cities as wide tiles, any number of them chosen. A chosen tile is white with a check, never
 * lime, as in `ChoiceTiles`. A city that isn't open says "Coming soon" and can't be chosen. With
 * `single` the tiles are radios: one city, as for a Team's home city.
 */
export function CityTiles({
  tiles,
  onToggle,
  label = "Cities",
  single = false,
}: {
  tiles: readonly CityTile[];
  onToggle: (city: City) => void;
  label?: string;
  single?: boolean;
}) {
  return (
    <View role={single ? "radiogroup" : "group"} accessibilityLabel={label} style={{ gap: 8 }}>
      {tiles.map(({ city, name, chosen, comingSoon, disabled }) => {
        const fg = chosen ? colors.bgBase : disabled ? colors.textMuted : colors.textPrimary;
        return (
          <PressBounce
            key={city}
            role={single ? "radio" : "checkbox"}
            accessibilityLabel={comingSoon ? `${name}, coming soon` : name}
            accessibilityState={{ checked: chosen, disabled }}
            disabled={disabled}
            onPress={() => onToggle(city)}
            scaleTo={0.98}
            style={{
              minHeight: 56,
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 14,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              backgroundColor: chosen ? colors.textPrimary : disabled ? "transparent" : stadium.fillFaint,
              borderWidth: 1,
              borderColor: chosen ? colors.textPrimary : disabled ? colors.borderSubtle : colors.borderStrong,
            }}
          >
            <Text style={{ flex: 1, fontFamily: FONT.heading, fontSize: 24, textTransform: "uppercase", color: fg }}>{name}</Text>
            {comingSoon ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: fg }}>Coming soon</Text> : null}
            {chosen ? <Icon as={Check} aria-hidden color={fg} size={20} /> : null}
          </PressBounce>
        );
      })}
    </View>
  );
}
