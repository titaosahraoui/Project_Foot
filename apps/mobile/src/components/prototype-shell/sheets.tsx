/**
 * PROTOTYPE: the two sheets the directions open from Home, both native-stack form sheets.
 *  - Team card: another Team at a glance, why it fits your window, and "Send challenge".
 *  - Actions (direction B): every action due, the first with the lime button.
 * A sheet never opens another sheet: each button closes this one before it goes on.
 */
import type { OpponentRecommendation, TeamAvailability } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock } from "lucide-react-native";
import * as React from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { api } from "../../lib/api";
import { describeFit } from "../../lib/fit-words";
import { distanceWords } from "../../lib/place-words";
import { queryKeys } from "../../lib/query-keys";
import { recordWords, reliabilityWords } from "../../lib/team-words";
import { FONT } from "../../theme/font-names";
import { ACTION_ICON } from "./HomeStadium";
import { PressBounce, thud } from "./motion";
import { BigNumber, Eyebrow, GhostButton, LimeButton } from "./parts";
import { TeamMark } from "./TeamMark";
import { useHomeData } from "./useHomeData";

export function TeamCardSheet() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { recommendation: o, availability } = useRoute<any>().params as {
    recommendation: OpponentRecommendation;
    availability?: TeamAvailability;
  };
  React.useEffect(() => thud(), []);
  const teamQuery = useQuery({ queryKey: queryKeys.team(o.team.id), queryFn: () => api.getTeam(o.team.id) });
  const board = useQuery({
    queryKey: queryKeys.leaderboard("algiers", { pageSize: 50 }),
    queryFn: () => api.getLeaderboard({ area: "algiers", page: 1, pageSize: 50 }),
  });
  const rank = board.data?.items.find((e) => e.team.id === o.team.id)?.rank;
  const c = teamQuery.data?.competitive;
  const windowMinutes = availability
    ? Math.round((Date.parse(availability.endAt) - Date.parse(availability.startAt)) / 60000)
    : o.explanation.overlapMinutes;

  const close = (then: () => void) => {
    nav.goBack();
    setTimeout(then, 250);
  };

  return (
    <View style={{ padding: 20, paddingBottom: insets.bottom + 16, gap: 18, backgroundColor: colors.surfacePanel }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <Animated.View entering={ZoomIn.springify().damping(10)}>
          <TeamMark id={o.team.id} name={o.team.name} size={64} />
        </Animated.View>
        <View style={{ flex: 1 }}>
          <Eyebrow>Team</Eyebrow>
          <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 31, color: colors.textPrimary, textTransform: "uppercase" }}>
            {o.team.name}
          </Text>
        </View>
      </View>

      <Animated.View entering={FadeInDown.delay(80)} style={styles.stats}>
        <Stat label="Elo" value={String(Math.round(o.team.elo))} />
        <Stat label="Rank" value={rank ? `#${rank}` : "—"} />
        <Stat
          label="W-D-L"
          value={c ? `${c.wins}-${c.draws}-${c.losses}` : "…"}
          a11y={c ? recordWords(c).label : undefined}
        />
        <Stat label="Reliable" value={o.reliability?.percentage != null ? `${o.reliability.percentage}%` : "New"} last />
      </Animated.View>

      <View style={{ gap: 6 }}>
        <Eyebrow>Why it fits your window</Eyebrow>
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary }}>
          {describeFit(o.explanation, windowMinutes)}
        </Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted }}>
          {distanceWords(o.distanceKm)} · {reliabilityWords(o.reliability).detail}
        </Text>
      </View>

      <View style={{ gap: 10 }}>
        {availability ? (
          <LimeButton
            label="Send challenge"
            onPress={() =>
              close(() =>
                nav.navigate("Play", {
                  screen: "SendChallengeConfirmation",
                  params: { challengerAvailability: availability, recommendation: o },
                  initial: false,
                }),
              )
            }
          />
        ) : null}
        <GhostButton
          label="Team page"
          onPress={() => close(() => nav.navigate("Play", { screen: "TeamDetail", params: { teamId: o.team.id }, initial: false }))}
        />
      </View>
    </View>
  );
}

function Stat({ label, value, a11y, last }: { label: string; value: string; a11y?: string; last?: boolean }) {
  return (
    <View accessible accessibilityLabel={a11y ?? `${label} ${value}`} style={[styles.stat, !last && styles.statDivider]}>
      <Eyebrow style={{ fontSize: 10 }}>{label}</Eyebrow>
      <BigNumber value={value} size={26} />
    </View>
  );
}

export function ActionsSheet() {
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const d = useHomeData();
  return (
    <View style={{ paddingTop: 18, paddingBottom: insets.bottom + 12, backgroundColor: colors.surfacePanel, maxHeight: 620 }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, paddingHorizontal: 20, paddingBottom: 10 }}>
        <BigNumber value={String(d.actions.length)} size={40} color={colors.brand} />
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary, textTransform: "uppercase" }}>
          Needs your action
        </Text>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
        {d.actions.map((a, i) => (
          <Animated.View key={a.id} entering={FadeInDown.delay(i * 60)}>
            {i === 0 ? (
              <View style={[styles.actionRow, { borderColor: colors.borderGreen, flexDirection: "column", alignItems: "stretch" }]}>
                <ActionBody a={a} />
                <LimeButton label={a.verb} onPress={() => { nav.goBack(); setTimeout(() => d.go.action(a), 250); }} />
              </View>
            ) : (
              <PressBounce
                scaleTo={0.98}
                accessibilityRole="button"
                onPress={() => { nav.goBack(); setTimeout(() => d.go.action(a), 250); }}
                style={styles.actionRow}
              >
                <View style={{ flex: 1 }}>
                  <ActionBody a={a} />
                </View>
                <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
              </PressBounce>
            )}
          </Animated.View>
        ))}
      </ScrollView>
    </View>
  );
}

function ActionBody({ a }: { a: ReturnType<typeof useHomeData>["actions"][number] }) {
  return (
    <View style={{ flexDirection: "row", gap: 12 }}>
      <View style={{ width: 34, height: 34, borderRadius: 9, backgroundColor: colors.surfaceContainerHighest, alignItems: "center", justifyContent: "center" }}>
        <Icon as={ACTION_ICON[a.target.screen]} aria-hidden color={colors.textPrimary} size={17} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{a.verb}</Text>
        <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{a.subject}</Text>
        {a.due ? (
          <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
            <Icon as={Clock} aria-hidden color={colors.warning} size={13} />
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12.5, color: colors.warning }}>{a.due}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: {
    flexDirection: "row",
    borderRadius: 14,
    backgroundColor: colors.bgSunken,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  stat: { flex: 1, alignItems: "center", paddingVertical: 10, gap: 2 },
  statDivider: { borderRightWidth: 1, borderRightColor: colors.borderDefault },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
});
