import { Crest, DivisionBadge, PressBounce } from "@/components/stadium";
import type { DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { divisionLabel } from "../../lib/division-mark";
import { recordWords } from "../../lib/team-words";
import { FONT } from "../../theme/font-names";
import { youBand, YouTag } from "./YouTag";

/**
 * One Team in the table: rank, crest, name, matches played and W-D-L, and the Elo big over the
 * Division. Your row
 * has a band and left edge in your crest's colour, bolder type and a white YOU tag. `note` stands
 * in for the numbers when the row is pinned without a rank ("Unranked · …").
 */
export function LeaderboardRow({
  rank,
  team,
  rating,
  division,
  matchesPlayed,
  wins,
  draws,
  losses,
  isViewer,
  note,
  onPress,
}: {
  rank: number | null;
  team: { id: string; name: string };
  rating: number;
  division: DivisionLevel | null;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  isViewer: boolean;
  note?: string | null;
  onPress?: () => void;
}) {
  const record = recordWords({ wins, draws, losses });
  const label = [
    isViewer ? "Your Team" : undefined,
    rank === null ? undefined : `No. ${rank}`,
    team.name,
    note ??
      [`${rating} Elo`, division ? divisionLabel(division) : undefined, `${matchesPlayed} played`, record.label]
        .filter(Boolean)
        .join(", "),
  ]
    .filter((part): part is string => Boolean(part))
    .join(", ");
  return (
    <PressBounce
      role={onPress ? "button" : undefined}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={onPress}
      scaleTo={0.98}
      style={[
        { minHeight: 60, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 14 },
        isViewer && youBand(team.id),
      ]}
    >
      <Text
        style={{
          width: 30,
          textAlign: "center",
          fontFamily: FONT.heading,
          fontSize: isViewer ? 22 : 19,
          color: isViewer ? colors.textPrimary : colors.textSecondary,
          fontVariant: ["tabular-nums"],
        }}
      >
        {rank ?? "—"}
      </Text>
      <Crest teamId={team.id} name={team.name} size={30} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text
            numberOfLines={2}
            style={{ flexShrink: 1, fontFamily: isViewer ? FONT.sansBold : FONT.sansMedium, fontSize: isViewer ? 16 : 15, color: colors.textPrimary }}
          >
            {team.name}
          </Text>
          {isViewer ? <YouTag /> : null}
        </View>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {note ?? `${matchesPlayed} MP · ${wins}-${draws}-${losses}`}
        </Text>
      </View>
      {note ? null : (
        <View style={{ alignItems: "flex-end" }}>
          <Text
            style={{ fontFamily: FONT.heading, fontSize: isViewer ? 28 : 24, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
          >
            {rating}
          </Text>
          {division ? <DivisionBadge level={division} /> : null}
        </View>
      )}
    </PressBounce>
  );
}
