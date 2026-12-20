import { Button, Crest, Panel } from "@/components/stadium";
import type { MatchLineupSnapshot } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { PencilLine } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FONT } from "../../theme/font-names";

type TeamLineup = { team: { id: string; name: string }; snapshot: MatchLineupSnapshot | null };

/** One Team's Lineup as a column: its crest and name, the formation code, then position code and name. */
function Column({ team, snapshot }: TeamLineup) {
  const players = snapshot ? [...snapshot.players].sort((a, b) => a.sortOrder - b.sortOrder) : [];
  const spoken =
    players.length > 0
      ? `${team.name} Lineup, ${snapshot!.formationCode}: ${players.map((p) => `${p.positionCode} ${p.displayName}`).join(", ")}`
      : `${team.name}: no Lineup yet`;
  return (
    <View accessible accessibilityLabel={spoken} style={{ flex: 1, gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Crest teamId={team.id} name={team.name} size={22} />
        <Text numberOfLines={2} style={{ flex: 1, fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary }}>
          {team.name}
        </Text>
      </View>
      {players.length > 0 ? (
        <>
          <Text style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
            {snapshot!.formationCode}
          </Text>
          {players.map((p) => (
            <View key={p.id} style={{ flexDirection: "row", gap: 8, alignItems: "baseline" }}>
              <Text style={{ width: 34, fontFamily: FONT.sansBold, fontSize: 12, color: colors.textSecondary }}>{p.positionCode}</Text>
              <Text numberOfLines={2} style={{ flex: 1, fontFamily: FONT.sansMedium, fontSize: 14, lineHeight: 18, color: colors.textPrimary }}>
                {p.displayName}
              </Text>
            </View>
          ))}
        </>
      ) : (
        <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>No Lineup yet.</Text>
      )}
    </View>
  );
}

/** Both Lineups side by side, with Change for the Captain while the Lineup can still be set. */
function LineupsPanel({
  home,
  away,
  onChange,
}: {
  home: TeamLineup;
  away: TeamLineup;
  /** Set only for the Captain while the Lineup can still be set. */
  onChange?: () => void;
}) {
  return (
    <Panel title="Lineups">
      <View style={{ flexDirection: "row", gap: 16 }}>
        <Column {...home} />
        <View aria-hidden style={{ width: 1, backgroundColor: colors.borderSubtle }} />
        <Column {...away} />
      </View>
      {onChange ? <Button variant="outline" label="Change" icon={PencilLine} accessibilityLabel="Change your Lineup" onPress={onChange} /> : null}
    </Panel>
  );
}

export { LineupsPanel };
