import { Panel } from "@/components/stadium";
import type { TournamentProposal } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { offerDays } from "../../lib/tournament-hosting";
import { FONT } from "../../theme/font-names";

/** Every match of an offer under its evening. Each match is one item. */
export function OfferSchedule({ offer }: { offer: NonNullable<TournamentProposal["offer"]> }) {
  return offerDays(offer).map(({ date, matches }) => (
    <View key={date} style={{ gap: 8 }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>
        {date}
      </Text>
      <Panel style={{ paddingVertical: 4, gap: 0 }}>
        {matches.map(({ number, time, what }, i) => (
          <View
            key={number}
            accessible
            accessibilityLabel={`${time}, ${what}`}
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              columnGap: 12,
              paddingVertical: 10,
              borderTopWidth: i === 0 ? 0 : 1,
              borderTopColor: colors.borderSubtle,
            }}
          >
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{time}</Text>
            <Text style={{ flexShrink: 1, fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary }}>{what}</Text>
          </View>
        ))}
      </Panel>
    </View>
  ));
}
