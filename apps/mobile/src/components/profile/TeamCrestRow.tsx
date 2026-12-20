import { Crest, PressBounce } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

/** One of your Teams: crest, name, your role and W-D-L, and the Elo big ("—" while Unranked). Opens the Team. */
export function TeamCrestRow({
  team,
  role,
  rated,
  onPress,
}: {
  team: { id: string; name: string; competitive: { rating: number; wins: number; draws: number; losses: number } };
  role: "Captain" | "Member";
  rated: boolean;
  onPress: () => void;
}) {
  const c = team.competitive;
  const elo = Math.round(c.rating);
  return (
    <PressBounce
      role="button"
      accessibilityLabel={`${team.name}, ${role}, ${c.wins} wins, ${c.draws} draws, ${c.losses} losses, ${rated ? `${elo} Elo` : "Unranked"}`}
      onPress={onPress}
      scaleTo={0.98}
      style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}
    >
      <Crest teamId={team.id} name={team.name} size={38} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>
          {team.name}
        </Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {role} · {c.wins}-{c.draws}-{c.losses}
        </Text>
      </View>
      <Text style={{ fontFamily: FONT.heading, fontSize: 26, color: rated ? colors.textPrimary : colors.textMuted, fontVariant: ["tabular-nums"] }}>
        {rated ? elo : "—"}
      </Text>
    </PressBounce>
  );
}
