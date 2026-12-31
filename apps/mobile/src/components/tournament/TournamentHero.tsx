import { Crest, Eyebrow, KindChip, Panel, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { PlayerTournament } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Trophy } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { PHASE_STATUS, type TournamentPhase } from "../../lib/tournaments";
import { FONT } from "../../theme/font-names";

/** The top of a tournament's page: its name, where it stands, why it was cancelled, and who won it. */
export function TournamentHero({
  tournament: { name, cancellationReason, winner },
  phase,
  isWinnerMine,
  onOpenTeam,
}: {
  tournament: PlayerTournament;
  phase: TournamentPhase;
  isWinnerMine: boolean;
  onOpenTeam: (teamId: string) => void;
}) {
  const { word, kind } = PHASE_STATUS[phase];
  return (
    <Panel>
      <Text
        accessibilityRole="header"
        maxFontSizeMultiplier={1.6}
        style={{ fontFamily: FONT.heading, fontSize: 32, lineHeight: 35, textTransform: "uppercase", color: colors.textPrimary }}
      >
        {name}
      </Text>
      <KindChip kind={kind} word={word} size="large" />
      {cancellationReason ? (
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>{`“${cancellationReason}”`}</Text>
      ) : null}
      {winner ? (
        <PressBounce
          role="button"
          accessibilityLabel={["Winner", winner.name, isWinnerMine && "your Team"].filter(Boolean).join(", ")}
          accessibilityHint="Opens the Team"
          onPress={() => onOpenTeam(winner.id)}
          style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
        >
          <Crest teamId={winner.id} name={winner.name} size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <Eyebrow>Winner</Eyebrow>
            <Text maxFontSizeMultiplier={1.6} style={{ fontFamily: FONT.heading, fontSize: 26, lineHeight: 29, color: colors.textPrimary }}>
              {winner.name}
            </Text>
          </View>
          <Icon as={Trophy} aria-hidden color={colors.textPrimary} size={26} />
        </PressBounce>
      ) : null}
    </Panel>
  );
}
