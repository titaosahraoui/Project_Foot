import { Crest, DivisionBadge, Entrance, PressBounce } from "@/components/stadium";
import type { LeaderboardEntry } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { divisionLabel } from "../../lib/division-mark";
import { podium } from "../../lib/leaderboard-view";
import { FONT } from "../../theme/font-names";
import { youBand, YouTag } from "./YouTag";

const PLINTH_HEIGHT: Record<number, number> = { 1: 86, 2: 62, 3: 46 };

/** The top three on plinths, 2, 1, 3: crest, name, Elo and Division over a plinth with the rank big. */
export function Podium({
  rows,
  onOpen,
}: {
  rows: readonly (LeaderboardEntry & { isViewer: boolean })[];
  onOpen: (teamId: string) => void;
}) {
  const stands = podium(rows);
  if (stands.length === 0) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 8 }}>
      {stands.map((r, i) => (
        <Entrance key={r.team.id} index={i} style={{ flex: 1 }}>
          <PressBounce
            role="button"
            accessibilityLabel={[
              r.isViewer ? "Your Team" : undefined,
              `No. ${r.rank}`,
              r.team.name,
              `${r.rating} Elo`,
              r.division ? divisionLabel(r.division) : undefined,
            ]
              .filter(Boolean)
              .join(", ")}
            onPress={() => onOpen(r.team.id)}
            style={{ alignItems: "center", gap: 6 }}
          >
            <Crest teamId={r.team.id} name={r.team.name} size={r.rank === 1 ? 52 : 42} />
            <Text
              numberOfLines={2}
              style={{
                textAlign: "center",
                fontFamily: r.isViewer ? FONT.sansBold : FONT.sansSemibold,
                fontSize: 13,
                color: colors.textPrimary,
                minHeight: 34,
              }}
            >
              {r.team.name}
            </Text>
            <Text style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
              {r.rating}
            </Text>
            {r.division ? <DivisionBadge level={r.division} /> : null}
            <View
              style={[
                {
                  alignSelf: "stretch",
                  height: PLINTH_HEIGHT[r.rank] ?? 46,
                  borderTopLeftRadius: 12,
                  borderTopRightRadius: 12,
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 4,
                  backgroundColor: stadium.fillChip,
                  borderWidth: 1,
                  borderColor: colors.borderDefault,
                },
                r.isViewer && youBand(r.team.id),
              ]}
            >
              <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: r.rank === 1 ? 40 : 30, color: colors.textPrimary }}>
                {r.rank}
              </Text>
              {r.isViewer ? <YouTag /> : null}
            </View>
          </PressBounce>
        </Entrance>
      ))}
    </View>
  );
}
