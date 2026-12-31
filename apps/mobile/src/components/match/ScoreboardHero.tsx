import { CountdownBar, Crest, Eyebrow, KindChip, PressBounce, Pulse, raisedSurface } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { MatchDetail, Shootout } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ChevronRight, Trophy } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { matchTournamentWords, scoreWords, type MatchPageView } from "../../lib/match-page";
import type { HeroCentre, MatchHero } from "../../lib/match-scoreboard";
import { FONT } from "../../theme/font-names";

function Side({ team, tag }: { team: { id: string; name: string }; tag: string }) {
  return (
    <View accessible accessibilityLabel={`${tag}: ${team.name}`} style={{ flex: 1, alignItems: "center", gap: 6 }}>
      <Eyebrow>{tag}</Eyebrow>
      <Crest teamId={team.id} name={team.name} size={64} />
      <Text
        numberOfLines={2}
        style={{ fontFamily: FONT.sansSemibold, fontSize: 15, lineHeight: 19, color: colors.textPrimary, textAlign: "center" }}
      >
        {team.name}
      </Text>
    </View>
  );
}

const BIG = { fontFamily: FONT.heading, fontSize: 40, lineHeight: 42, color: colors.textPrimary, fontVariant: ["tabular-nums"] } as const;
const SMALL = { fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary, textAlign: "center" } as const;

/** Home first, like the score above it. */
const penaltyWords = ({ homeScore, awayScore }: Shootout) => `${scoreWords(homeScore, awayScore)} on penalties`;

function centreLabel(centre: HeroCentre, match: MatchDetail): string {
  switch (centre.kind) {
    case "clock":
      return [`Kick-off ${centre.day}, ${centre.clock}`, centre.untilSpoken].filter(Boolean).join(", ");
    case "live":
      return "Live, being played now";
    case "dashes":
      return "No score yet";
    case "score":
      return [
        `Full time: ${match.homeTeam.name} ${centre.home}`,
        `${match.awayTeam.name} ${centre.away}`,
        centre.shootout && penaltyWords(centre.shootout),
      ]
        .filter(Boolean)
        .join(", ");
  }
}

/** Between the crests: the kick-off clock, LIVE with a pulsing dot, dashes, or the score. One item. */
function Centre({ centre, match }: { centre: HeroCentre; match: MatchDetail }) {
  return (
    <View accessible accessibilityLabel={centreLabel(centre, match)} style={{ alignItems: "center", minWidth: 96, gap: 2 }}>
      {centre.kind === "clock" ? (
        <>
          <Text allowFontScaling={false} style={BIG}>
            {centre.clock}
          </Text>
          <Text numberOfLines={2} style={SMALL}>
            {centre.day}
          </Text>
          {centre.until ? <Text style={[SMALL, { color: colors.textPrimary }]}>{centre.until}</Text> : null}
        </>
      ) : centre.kind === "live" ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Pulse>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.loss }} />
          </Pulse>
          <Text allowFontScaling={false} style={[BIG, { fontSize: 32 }]}>
            LIVE
          </Text>
        </View>
      ) : centre.kind === "dashes" ? (
        <Text allowFontScaling={false} style={[BIG, { color: colors.textMuted }]}>
          –  –
        </Text>
      ) : (
        <>
          <Text allowFontScaling={false} style={[BIG, { fontSize: 48, lineHeight: 50 }]}>
            {centre.home}–{centre.away}
          </Text>
          <Text style={SMALL}>{centre.shootout ? penaltyWords(centre.shootout) : "Full time"}</Text>
        </>
      )}
    </View>
  );
}

/**
 * The Match page's Scoreboard: the status chip, both crests tagged You, Home or Away with the
 * centre between them, the state's line, and the deadline that drains: "Lineup locks in" before
 * kick-off, and the time left to dispute the score of a tournament match. That match also names its
 * tournament and stage, which open the tournament.
 */
function ScoreboardHero({
  match,
  view,
  hero,
  onOpenTournament,
}: {
  match: MatchDetail;
  view: MatchPageView;
  hero: MatchHero;
  onOpenTournament: (tournamentId: string) => void;
}) {
  const { countdown } = hero;
  const { tournament } = match;
  return (
    <View style={[raisedSurface, { padding: 18, gap: 16 }]}>
      <KindChip kind={view.status.kind} word={view.status.label} size="large" />

      {tournament ? (
        <PressBounce
          role="button"
          accessibilityLabel={matchTournamentWords(tournament).replace(" · ", ", ")}
          accessibilityHint="Opens the tournament"
          onPress={() => onOpenTournament(tournament.id)}
          scaleTo={0.98}
          style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}
        >
          <Icon as={Trophy} aria-hidden color={colors.textSecondary} size={18} />
          <Text style={{ flex: 1, fontFamily: FONT.sansSemibold, fontSize: 15, lineHeight: 20, color: colors.textPrimary }}>
            {matchTournamentWords(tournament)}
          </Text>
          <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
        </PressBounce>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Side team={match.homeTeam} tag={hero.tags.home} />
        <Centre centre={hero.centre} match={match} />
        <Side team={match.awayTeam} tag={hero.tags.away} />
      </View>

      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, lineHeight: 21, color: colors.textSecondary, textAlign: "center" }}>
        {view.line}
      </Text>

      {countdown ? (
        <View style={{ gap: 6 }}>
          <CountdownBar remainingMs={countdown.remainingMs} totalMs={countdown.totalMs} label={countdown.label} />
          {countdown.line ? (
            <Text style={{ fontFamily: FONT.sans, fontSize: 13, lineHeight: 18, color: colors.textSecondary }}>{countdown.line}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export { ScoreboardHero };
