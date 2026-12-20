import { CountdownBar, Crest, Eyebrow, KindChip, Pulse, raisedSurface } from "@/components/stadium";
import type { MatchDetail } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import type { MatchPageView } from "../../lib/match-page";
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

function centreLabel(centre: HeroCentre, match: MatchDetail): string {
  switch (centre.kind) {
    case "clock":
      return [`Kick-off ${centre.day}, ${centre.clock}`, centre.untilSpoken].filter(Boolean).join(", ");
    case "live":
      return "Live, being played now";
    case "dashes":
      return "No score yet";
    case "score":
      return `Full time: ${match.homeTeam.name} ${centre.home}, ${match.awayTeam.name} ${centre.away}`;
  }
}

/** Between the crests: the kick-off clock, LIVE with a pulsing dot, dashes, or the agreed score. One item. */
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
          <Text style={SMALL}>{centre.caption}</Text>
        </>
      )}
    </View>
  );
}

/**
 * The Match page's Scoreboard: the status chip, both crests tagged You, Home or Away with the
 * centre between them, the state's line, and, before kick-off, "Lineup locks in" draining to the
 * lineup deadline.
 */
function ScoreboardHero({ match, view, hero }: { match: MatchDetail; view: MatchPageView; hero: MatchHero }) {
  const lock = hero.lineupLock;
  return (
    <View style={[raisedSurface, { padding: 18, gap: 16 }]}>
      <KindChip kind={view.status.kind} word={view.status.label} size="large" />

      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Side team={match.homeTeam} tag={hero.tags.home} />
        <Centre centre={hero.centre} match={match} />
        <Side team={match.awayTeam} tag={hero.tags.away} />
      </View>

      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, lineHeight: 21, color: colors.textSecondary, textAlign: "center" }}>
        {view.line}
      </Text>

      {lock ? (
        <View style={{ gap: 6 }}>
          <CountdownBar remainingMs={lock.remainingMs} totalMs={lock.totalMs} label={`Lineup locks in ${lock.left}`} />
          {lock.line ? (
            <Text style={{ fontFamily: FONT.sans, fontSize: 13, lineHeight: 18, color: colors.textSecondary }}>{lock.line}</Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export { ScoreboardHero };
