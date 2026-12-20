import type * as React from "react";
import { Icon } from "@/components/ui/icon";
import { Button, Crest, Panel, PressBounce } from "@/components/stadium";
import type { OpponentRecommendation, TeamAvailability } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { ArrowDown, ArrowUp, ChevronRight, Clock, Equal } from "lucide-react-native";
import { Text, View } from "react-native";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { distanceWords } from "../../lib/place-words";
import { eloGap, type EloDirection } from "../../lib/standing";
import { reliabilityWords } from "../../lib/team-words";
import { formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { SectionHeading } from "./SectionHeading";

const GAP_ICON: Record<EloDirection, typeof ArrowUp> = { above: ArrowUp, below: ArrowDown, level: Equal };

/**
 * The next open window and its first opponents, each with its crest and Elo, or the step that gets
 * some. A tap opens the Team card. `opponents` is undefined while they load; `status` covers their
 * loading and errors. `myElo` is null while your Team has no Elo, and then no gap shows.
 */
function WindowOpponents({
  window,
  opponents,
  myElo,
  now,
  status,
  onOpenOpponent,
  onSeeAll,
  onPublish,
}: {
  window: TeamAvailability | undefined;
  opponents: readonly OpponentRecommendation[] | undefined;
  myElo: number | null;
  now: Date;
  status?: React.ReactNode;
  onOpenOpponent: (opponent: OpponentRecommendation) => void;
  onSeeAll: () => void;
  onPublish: () => void;
}) {
  if (!window) {
    return (
      <View style={{ gap: 10 }}>
        <SectionHeading>Opponents for your window</SectionHeading>
        <Panel>
          <Text style={{ fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary }}>Publish a window to get opponents.</Text>
          <Button variant="outline" label="Publish a window" onPress={onPublish} />
        </Panel>
      </View>
    );
  }
  const list = opponents ?? [];
  return (
    <View style={{ gap: 10 }}>
      <SectionHeading count={opponents && !status ? list.length : undefined}>Opponents for your window</SectionHeading>
      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
        <Icon as={Clock} aria-hidden color={colors.textMuted} size={14} />
        <Text style={{ flex: 1, fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {[formatWhenRange(window.startAt, window.endAt, now), FORMAT_LABEL[window.format]].join(" · ")}
        </Text>
      </View>
      <Panel style={{ padding: 0, gap: 0, overflow: "hidden" }}>
        {status ? (
          <View style={{ padding: 16 }}>{status}</View>
        ) : list.length === 0 ? (
          <Text style={{ padding: 16, fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary }}>
            No opponents for this window yet.
          </Text>
        ) : (
          list.map((opponent, i) => (
            <OpponentLine key={opponent.availabilityId} opponent={opponent} myElo={myElo} first={i === 0} onPress={() => onOpenOpponent(opponent)} />
          ))
        )}
      </Panel>
      <Button variant="outline" label="See all opponents" onPress={onSeeAll} />
    </View>
  );
}

function OpponentLine({
  opponent,
  myElo,
  first,
  onPress,
}: {
  opponent: OpponentRecommendation;
  myElo: number | null;
  first: boolean;
  onPress: () => void;
}) {
  const elo = Math.round(opponent.team.elo);
  const gap = eloGap(myElo, opponent.team.elo);
  const meta = [distanceWords(opponent.distanceKm), reliabilityWords(opponent.reliability).headline].join(" · ");
  return (
    <PressBounce
      role="button"
      accessibilityLabel={[opponent.team.name, `${elo} Elo`, gap?.words, meta].filter(Boolean).join(", ")}
      accessibilityHint="Opens its Team card"
      onPress={onPress}
      scaleTo={0.98}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 12,
        minHeight: 64,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: colors.borderSubtle,
      }}
    >
      <Crest teamId={opponent.team.id} name={opponent.team.name} size={36} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>
          {opponent.team.name}
        </Text>
        <Text numberOfLines={2} style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted }}>
          {meta}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end", gap: 1 }}>
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {elo}
        </Text>
        {gap ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
            <Icon as={GAP_ICON[gap.direction]} aria-hidden color={colors.textSecondary} size={11} />
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
              {gap.direction === "level" ? "Level" : gap.gap}
            </Text>
          </View>
        ) : (
          <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted }}>Elo</Text>
        )}
      </View>
      <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={16} />
    </PressBounce>
  );
}

export { WindowOpponents };
