/**
 * PROTOTYPE, direction C "Matchday board". The desktop's Today board on a phone.
 * A scoreboard band of the Team's numbers, a strip of the next seven days, and one timeline of
 * what's coming: deadlines, the match and the open window, in time order. The bar is a docked tray.
 * The least motion of the three: a crossfade on the bar, numbers that count up, rows that fade in.
 */
import { colors } from "@footconnect/ui";
import { CalendarClock, ChevronRight, Radar, Trophy } from "lucide-react-native";
import * as React from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBadge } from "@/components/screen";
import { Icon } from "@/components/ui/icon";
import { ALGIERS_OFFSET_MS } from "../../lib/algiers-time";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import type { HomeAction } from "../../lib/home-actions";
import { getRatingDisplay } from "../../lib/rating-display";
import { recordWords } from "../../lib/team-words";
import { formatClock, formatDay } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { ACTION_ICON, NoTeam } from "./HomeStadium";
import { PressBounce, tick, useCountUp } from "./motion";
import { BellButton, Eyebrow, LimeButton } from "./parts";
import { TeamMark } from "./TeamMark";
import type { HomeData } from "./useHomeData";

const DAY_MS = 86_400_000;
const dayNo = (ms: number) => Math.floor((ms + ALGIERS_OFFSET_MS) / DAY_MS);
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

type Item =
  | { kind: "action"; at: number | null; action: HomeAction }
  | { kind: "match"; at: number }
  | { kind: "window"; at: number };

export function HomeBoard({ d }: { d: HomeData }) {
  const insets = useSafeAreaInsets();
  const team = d.activeTeam;
  const [day, setDay] = React.useState<number | null>(null);

  const items: Item[] = [
    ...d.actions.map((a) => ({ kind: "action" as const, at: a.deadline ? Date.parse(a.deadline) : null, action: a })),
    ...(d.nextMatch ? [{ kind: "match" as const, at: Date.parse(d.nextMatch.startAt) }] : []),
    ...(d.openWindow ? [{ kind: "window" as const, at: Date.parse(d.openWindow.startAt) }] : []),
  ].sort((a, b) => (a.at ?? 0) - (b.at ?? 0));
  const today = dayNo(d.now.getTime());
  const shown = day === null ? items : items.filter((i) => i.at !== null && dayNo(i.at) === day);
  const firstAction = d.actions[0];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase }}>
      {/* A plain top bar: title, then the bell. */}
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        {team ? <TeamMark id={team.id} name={team.name} size={28} /> : null}
        <Text accessibilityRole="header" numberOfLines={1} style={styles.topTitle}>
          {team?.name ?? "Home"}
        </Text>
        <BellButton unread={d.unread} onPress={d.go.notifications} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 48, gap: 16 }}
        refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} tintColor={colors.brand} />}
      >
        {d.teamsQuery.isPending ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
        ) : !team ? (
          <View style={{ paddingHorizontal: 16 }}>
            <NoTeam d={d} />
          </View>
        ) : (
          <>
            <Scoreboard d={d} />

            {/* The next seven days. A day with something on it carries a mark per kind. */}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
              <DayChip label="All" sub={String(items.length)} selected={day === null} onPress={() => setDay(null)} />
              {Array.from({ length: 7 }, (_, i) => today + i).map((n) => {
                const on = items.filter((it) => it.at !== null && dayNo(it.at) === n);
                const wall = new Date(n * DAY_MS);
                return (
                  <DayChip
                    key={n}
                    label={n === today ? "Today" : DAY_NAMES[wall.getUTCDay()]!}
                    sub={String(wall.getUTCDate())}
                    selected={day === n}
                    marks={{
                      match: on.some((i) => i.kind === "match"),
                      window: on.some((i) => i.kind === "window"),
                      due: on.some((i) => i.kind === "action"),
                    }}
                    onPress={() => setDay(n)}
                  />
                );
              })}
            </ScrollView>

            {/* Coming up: one timeline. */}
            <View style={styles.panel}>
              <View style={styles.panelHead}>
                <Text accessibilityRole="header" style={styles.panelTitle}>Coming up</Text>
                <Text style={styles.count}>{shown.length}</Text>
              </View>
              {shown.length === 0 ? (
                <View style={{ padding: 16, gap: 12 }}>
                  <Text style={styles.body}>{day === null ? "Nothing booked or due." : "Nothing on this day."}</Text>
                  {d.isCaptain && d.actions.length === 0 && day === null ? (
                    <LimeButton label="Find an opponent" onPress={d.go.allOpponents} />
                  ) : null}
                </View>
              ) : (
                shown.map((it, i) => (
                  <Animated.View key={`${it.kind}-${i}-${day}`} entering={FadeInDown.delay(i * 50).duration(260)}>
                    {it.kind === "action" ? (
                      <ActionRow d={d} action={it.action} primary={it.action === firstAction} />
                    ) : it.kind === "match" ? (
                      <MatchRow d={d} />
                    ) : (
                      <WindowRow d={d} />
                    )}
                  </Animated.View>
                ))
              )}
            </View>

            {d.isCaptain && d.actions.length > 0 ? (
              <PressBounce accessibilityRole="button" onPress={d.go.allOpponents} style={styles.footerLink}>
                <Icon as={Radar} aria-hidden color={colors.textPrimary} size={18} />
                <Text style={[styles.rowTitle, { flex: 1 }]}>Find an opponent</Text>
                <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
              </PressBounce>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Scoreboard({ d }: { d: HomeData }) {
  const team = d.activeTeam!;
  const rating = getRatingDisplay(team.competitive);
  const elo = useCountUp(rating.value);
  const latest = d.history[0];
  const cells: { label: string; value: string; sub?: string; a11y: string; onPress?: () => void }[] = [
    {
      label: "Elo",
      value: rating.isRated ? String(elo ?? "") : "—",
      sub: latest ? `${latest.ratingChange >= 0 ? "+" : "−"}${Math.abs(latest.ratingChange)}` : undefined,
      a11y: rating.isRated ? `${rating.label} Elo` : "Unranked",
      onPress: d.go.leaderboard,
    },
    { label: "Rank", value: d.rank ? `#${d.rank}` : "—", sub: "Algiers", a11y: d.rank ? `Number ${d.rank} in Algiers` : "Not ranked", onPress: d.go.leaderboard },
    {
      label: "W-D-L",
      value: `${team.competitive.wins}-${team.competitive.draws}-${team.competitive.losses}`,
      a11y: recordWords(team.competitive).label,
    },
    {
      label: "Reliable",
      value: d.reliability?.percentage != null ? `${d.reliability.percentage}%` : "New",
      a11y: d.reliability?.percentage != null ? `${d.reliability.percentage}% reliable` : "New Team",
    },
  ];
  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.board}>
      {cells.map((c, i) => {
        const body = (
          <>
            <Eyebrow style={{ fontSize: 10 }}>{c.label}</Eyebrow>
            <Text adjustsFontSizeToFit={false} numberOfLines={1} style={styles.boardValue}>
              {c.value}
            </Text>
            <Text style={[styles.boardSub, c.label === "Elo" && c.sub ? { color: c.sub.startsWith("+") ? colors.win : colors.loss } : null]}>
              {c.sub ?? " "}
            </Text>
          </>
        );
        const style = [styles.boardCell, i > 0 && styles.boardDivider];
        return c.onPress ? (
          <PressBounce key={c.label} accessibilityRole="button" accessibilityLabel={c.a11y} onPress={c.onPress} style={style}>
            {body}
          </PressBounce>
        ) : (
          <View key={c.label} accessible accessibilityLabel={c.a11y} style={style}>
            {body}
          </View>
        );
      })}
    </Animated.View>
  );
}

function DayChip({
  label,
  sub,
  selected,
  marks,
  onPress,
}: {
  label: string;
  sub: string;
  selected: boolean;
  marks?: { match: boolean; window: boolean; due: boolean };
  onPress: () => void;
}) {
  const words = marks
    ? [marks.match && "match", marks.window && "window", marks.due && "deadline"].filter(Boolean).join(", ")
    : "";
  return (
    <PressBounce
      role="button"
      aria-selected={selected}
      accessibilityLabel={`${label} ${sub}${words ? `, ${words}` : ""}`}
      onPress={() => {
        tick();
        onPress();
      }}
      style={[styles.day, selected && { borderColor: colors.textPrimary, backgroundColor: colors.surfaceContainerHigh }]}
    >
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: selected ? colors.textPrimary : colors.textMuted }}>{label}</Text>
      <Text style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary }}>{sub}</Text>
      <View style={{ flexDirection: "row", gap: 3, height: 6 }}>
        {marks?.match ? <View style={[styles.dot, { backgroundColor: colors.textPrimary }]} /> : null}
        {marks?.window ? <View style={[styles.dot, { borderWidth: 1, borderColor: colors.textSecondary }]} /> : null}
        {marks?.due ? <View style={[styles.dot, { backgroundColor: colors.warning }]} /> : null}
      </View>
    </PressBounce>
  );
}

function TimeCol({ at, now }: { at: number | null; now: Date }) {
  const iso = at ? new Date(at).toISOString() : null;
  return (
    <View style={{ width: 60 }}>
      <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary }}>{iso ? formatClock(iso) : "Now"}</Text>
      <Text numberOfLines={1} style={{ fontFamily: FONT.sansMedium, fontSize: 11, color: colors.textMuted }}>
        {iso ? formatDay(iso, now) : ""}
      </Text>
    </View>
  );
}

function ActionRow({ d, action, primary }: { d: HomeData; action: HomeAction; primary: boolean }) {
  return (
    <View style={styles.row}>
      <TimeCol at={action.deadline ? Date.parse(action.deadline) : null} now={d.now} />
      <View style={{ flex: 1, gap: 6 }}>
        <PressBounce scaleTo={0.98} accessibilityRole="button" onPress={() => d.go.action(action)} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <View style={styles.rowIcon}>
            <Icon as={ACTION_ICON[action.target.screen]} aria-hidden color={colors.warning} size={17} />
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.rowTitle}>{action.verb}</Text>
            <Text numberOfLines={2} style={styles.muted}>{action.subject}</Text>
          </View>
        </PressBounce>
        {action.due ? <StatusBadge kind="waiting" label={action.due} /> : null}
        {primary ? <LimeButton label={action.verb} onPress={() => d.go.action(action)} style={{ marginTop: 4 }} /> : null}
      </View>
    </View>
  );
}

function MatchRow({ d }: { d: HomeData }) {
  const m = d.nextMatch!;
  return (
    <PressBounce scaleTo={0.98} accessibilityRole="button" onPress={() => d.go.match(m)} style={styles.row}>
      <TimeCol at={Date.parse(m.startAt)} now={d.now} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <View style={styles.rowIcon}>
            <Icon as={Trophy} aria-hidden color={colors.textPrimary} size={17} />
          </View>
          <Text numberOfLines={1} style={[styles.rowTitle, { flex: 1 }]}>Match · {FORMAT_LABEL[m.format] ?? m.format}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TeamMark id={m.homeTeamId} name={m.homeTeam.name} size={24} />
          <Text numberOfLines={1} style={[styles.body, { flexShrink: 1 }]}>{m.homeTeam.name}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TeamMark id={m.awayTeamId} name={m.awayTeam.name} size={24} />
          <Text numberOfLines={1} style={[styles.body, { flexShrink: 1 }]}>{m.awayTeam.name}</Text>
        </View>
        <Text numberOfLines={1} style={styles.muted}>{m.pitch.name}</Text>
        <StatusBadge kind="confirmed" />
      </View>
    </PressBounce>
  );
}

function WindowRow({ d }: { d: HomeData }) {
  const w = d.openWindow!;
  return (
    <PressBounce scaleTo={0.98} accessibilityRole="button" onPress={d.go.allOpponents} style={styles.row}>
      <TimeCol at={Date.parse(w.startAt)} now={d.now} />
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
          <View style={styles.rowIcon}>
            <Icon as={CalendarClock} aria-hidden color={colors.textPrimary} size={17} />
          </View>
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={styles.rowTitle}>Your window · {FORMAT_LABEL[w.format]}</Text>
            <Text style={styles.muted}>Until {formatClock(w.endAt)}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View style={{ flexDirection: "row" }}>
            {d.opponents.map((o, i) => (
              <View key={o.availabilityId} style={{ marginLeft: i === 0 ? 0 : -8 }}>
                <TeamMark id={o.team.id} name={o.team.name} size={26} />
              </View>
            ))}
          </View>
          <Text style={[styles.body, { flex: 1 }]}>
            {d.opponentsLoading ? "Loading opponents…" : d.opponents.length === 0 ? "No opponents yet" : `${d.opponents.length} ${d.opponents.length === 1 ? "opponent" : "opponents"}`}
          </Text>
          <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
        </View>
      </View>
    </PressBounce>
  );
}

const styles = StyleSheet.create({
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 8,
    backgroundColor: colors.bgBase,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.borderDefault,
  },
  topTitle: { flex: 1, fontFamily: FONT.sansSemibold, fontSize: 17, color: colors.textPrimary },
  board: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 14,
    backgroundColor: colors.bgSunken,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    overflow: "hidden",
  },
  boardCell: { flex: 1, paddingVertical: 12, paddingHorizontal: 8, alignItems: "center", gap: 2 },
  boardDivider: { borderLeftWidth: 1, borderLeftColor: colors.borderDefault },
  boardValue: { fontFamily: FONT.heading, fontSize: 28, color: colors.textPrimary, fontVariant: ["tabular-nums"] },
  boardSub: { fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted },
  day: {
    width: 58,
    paddingVertical: 8,
    borderRadius: 12,
    alignItems: "center",
    gap: 2,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.surfacePanel,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  panel: {
    marginHorizontal: 16,
    borderRadius: 16,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    overflow: "hidden",
  },
  panelHead: { flexDirection: "row", alignItems: "center", gap: 8, padding: 14, paddingBottom: 8 },
  panelTitle: { fontFamily: FONT.sansSemibold, fontSize: 17, color: colors.textPrimary },
  count: { fontFamily: FONT.sansBold, fontSize: 12, color: colors.textSecondary },
  row: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  rowIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceContainerHigh,
  },
  rowTitle: { fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary },
  body: { fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary },
  muted: { fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted },
  footerLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 16,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
});
