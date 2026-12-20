import { Entrance, Eyebrow, Panel, useCountUp } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import type { ResultCard as ResultCardView } from "../../lib/match-scoreboard";
import { FONT } from "../../theme/font-names";

const TONE = { WIN: colors.win, DRAW: colors.draw, LOSS: colors.loss } as const;
const SPOKEN = { WIN: "Win", DRAW: "Draw", LOSS: "Loss" } as const;

/**
 * A verified match's result for the viewer's Team: WIN, DRAW or LOSS (the word carries it, the
 * colour only follows), then the Team's Elo counting up from before to after, and the change with
 * its sign once the count lands. With Reduce Motion the Elo and the change show at once.
 */
function ResultCard({ result, teamName }: { result: ResultCardView; teamName: string }) {
  const elo = result.elo;
  const shown = useCountUp(elo?.after ?? null, elo ? { from: elo.before, durationMs: 1100 } : undefined);
  const landed = elo !== null && shown === elo.after;
  const label = [
    `${SPOKEN[result.outcome]} for ${teamName}`,
    elo ? `Elo ${elo.before} to ${elo.after}, ${elo.change}` : null,
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <Panel style={{ borderColor: TONE[result.outcome] }}>
      <View accessible accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Eyebrow>Result</Eyebrow>
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, color: TONE[result.outcome] }}>
            {result.outcome}
          </Text>
        </View>
        {elo ? (
          <View style={{ alignItems: "flex-end", gap: 2 }}>
            <Eyebrow>Elo</Eyebrow>
            <Text
              allowFontScaling={false}
              style={{ fontFamily: FONT.heading, fontSize: 40, lineHeight: 42, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
            >
              {shown ?? elo.after}
            </Text>
            <View style={{ minHeight: 20 }}>
              {landed ? (
                <Entrance>
                  <Text style={{ fontFamily: FONT.sansBold, fontSize: 15, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
                    {elo.change}
                  </Text>
                </Entrance>
              ) : null}
            </View>
          </View>
        ) : null}
      </View>
    </Panel>
  );
}

export { ResultCard };
