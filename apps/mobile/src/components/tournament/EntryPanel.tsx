import { Button, Crest, KindChip, Panel } from "@/components/stadium";
import type { PlayerEntry, Tournament } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import { entryStatus } from "../../lib/tournaments";
import { FONT } from "../../theme/font-names";

/** The Entry of one of the viewer's Teams. Withdraw is its Captain's, so `onWithdraw` is set only for them. */
export function EntryPanel({
  entry,
  team,
  tournament,
  withdrawing,
  onWithdraw,
}: {
  entry: PlayerEntry;
  team: { id: string; name: string };
  tournament: Pick<Tournament, "entryFeeAmountMinor" | "host">;
  withdrawing: boolean;
  onWithdraw?: () => void;
}) {
  const { word, kind, detail } = entryStatus(entry, tournament);
  return (
    <Panel>
      <View accessible accessibilityLabel={["Your Team", team.name, word, detail].filter(Boolean).join(", ")} style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Crest teamId={team.id} name={team.name} size={34} />
          <Text style={{ flex: 1, fontFamily: FONT.sansBold, fontSize: 17, color: colors.textPrimary }}>{team.name}</Text>
        </View>
        <KindChip kind={kind} word={word} />
        {detail ? <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{detail}</Text> : null}
      </View>
      {onWithdraw ? (
        <Button variant="outline" label="Withdraw" accessibilityLabel={`Withdraw ${team.name}`} busy={withdrawing} onPress={onWithdraw} />
      ) : null}
    </Panel>
  );
}
