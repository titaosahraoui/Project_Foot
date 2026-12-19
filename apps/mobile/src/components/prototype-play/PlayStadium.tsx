/**
 * PROTOTYPE: Play in the Stadium direction, two compositions.
 *  A "Matchday hub": one page. Your window as a scoreboard with the opponent count and the lime
 *    "Find an opponent", then opponents as a strip of crests, challenges, matches and windows.
 *  B "Fixtures board": three boards behind a segmented control (Opponents, Challenges, Matches),
 *    with "Find an opponent" docked above the tab bar on every board.
 * "Find an opponent" is Play's one lime button in both: nothing else on Play is lime, and answering
 * a challenge happens on its page, where Accept is that page's lime button.
 */
import type { MatchChallengeSummary, MatchSummary } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { GlassView } from "expo-glass-effect";
import { CalendarPlus, ChevronRight, Clock, History, MapPin } from "lucide-react-native";
import * as React from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeInRight, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { bookStepFor, challengeSide, challengeStatus, type ChallengeSide } from "../../lib/challenge-words";
import { matchStatusWords } from "../../lib/match-page";
import { distanceWords } from "../../lib/place-words";
import { reliabilityWords } from "../../lib/team-words";
import { formatClock, formatDay, formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { StadiumBackdrop } from "../prototype-shell/Backdrop";
import { PressBounce, tick, useCountUp } from "../prototype-shell/motion";
import { BigNumber, Eyebrow, GhostButton, LimeButton, Panel } from "../prototype-shell/parts";
import { glassAvailable } from "../prototype-shell/tab-bars";
import { TeamMark } from "../prototype-shell/TeamMark";
import { Card, countdownText, Dock, StatusChip, text, TOP_BAR, useTicker } from "./kit";
import type { PlayData } from "./usePlayData";

// ———————————————————————————————————————————— shared rows

function ChallengeLine({ c, d, now }: { c: MatchChallengeSummary; d: PlayData; now: Date }) {
  const side = challengeSide(c, d.myTeamIds);
  const status = challengeStatus(c, side, now, bookStepFor(d.queue, c.id));
  const other = side === "received" ? c.challengerTeam : c.opponentTeam;
  const left = c.status === "PENDING" ? countdownText(c.responseDeadline, now) : null;
  return (
    <PressBounce
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${side === "received" ? "From" : "To"} ${other.name}, ${Math.round(other.elo)} Elo. ${status.label}. ${formatWhenRange(c.startAt, c.endAt, now)}`}
      onPress={() => d.go.challenge(c.id)}
      style={styles.row}
    >
      <TeamMark id={other.id} name={other.name} size={38} />
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Text style={styles.dir}>{side === "received" ? "FROM" : "TO"}</Text>
          <Text numberOfLines={1} style={[text.rowTitle, { flexShrink: 1 }]}>{other.name}</Text>
        </View>
        <Text numberOfLines={1} style={text.muted}>
          {formatWhenRange(c.startAt, c.endAt, now)} · {FORMAT_LABEL[c.format]}
        </Text>
        <StatusChip kind={status.kind} label={status.label} size="sm" />
      </View>
      <View style={{ alignItems: "flex-end", gap: 2 }}>
        {left ? (
          <>
            <Text style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.warning, fontVariant: ["tabular-nums"] }}>{left}</Text>
            <Eyebrow style={{ fontSize: 9 }}>to answer</Eyebrow>
          </>
        ) : (
          <>
            <BigNumber value={String(Math.round(other.elo))} size={22} />
            <Eyebrow style={{ fontSize: 9 }}>Elo</Eyebrow>
          </>
        )}
      </View>
    </PressBounce>
  );
}

function MatchLine({ m, d, now, big = false }: { m: MatchSummary; d: PlayData; now: Date; big?: boolean }) {
  const status = matchStatusWords(m.status);
  return (
    <PressBounce
      scaleTo={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${m.homeTeam.name} v ${m.awayTeam.name}, ${formatWhenRange(m.startAt, m.endAt, now)}, ${m.pitch.name}. ${status.label}`}
      onPress={() => d.go.match(m.id)}
      style={big ? styles.fixtureBig : styles.row}
    >
      <View style={{ width: big ? 74 : 62, alignItems: "flex-start" }}>
        <BigNumber value={formatClock(m.startAt)} size={big ? 30 : 24} />
        <Text style={[text.muted, { fontSize: 11.5 }]}>{FORMAT_LABEL[m.format]}</Text>
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TeamMark id={m.homeTeamId} name={m.homeTeam.name} size={22} />
          <Text numberOfLines={1} style={[text.strong, { flex: 1 }]}>{m.homeTeam.name}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TeamMark id={m.awayTeamId} name={m.awayTeam.name} size={22} />
          <Text numberOfLines={1} style={[text.strong, { flex: 1 }]}>{m.awayTeam.name}</Text>
        </View>
        <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
          <Icon as={MapPin} aria-hidden color={colors.textMuted} size={12} />
          <Text numberOfLines={1} style={[text.muted, { flex: 1, fontSize: 12 }]}>{m.pitch.name}</Text>
        </View>
      </View>
      <StatusChip kind={status.kind} label={status.label} size="sm" />
    </PressBounce>
  );
}

function OpponentTile({ o, onPress, i }: { o: PlayData["opponents"][number]; onPress: () => void; i: number }) {
  return (
    <Animated.View entering={FadeInRight.delay(80 + i * 60).duration(360)}>
      <PressBounce
        accessibilityRole="button"
        accessibilityLabel={`${o.team.name}, ${Math.round(o.team.elo)} Elo, ${distanceWords(o.distanceKm)}, fit ${o.score}. Open the Team card`}
        onPress={onPress}
        style={styles.oppTile}
      >
        <TeamMark id={o.team.id} name={o.team.name} size={50} />
        <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 16, lineHeight: 17, color: colors.textPrimary, textAlign: "center", textTransform: "uppercase", minHeight: 34 }}>
          {o.team.name}
        </Text>
        <BigNumber value={String(Math.round(o.team.elo))} size={26} />
        <Text style={[text.muted, { fontSize: 11.5 }]}>{distanceWords(o.distanceKm)}</Text>
        <FitBar score={o.score} />
      </PressBounce>
    </Animated.View>
  );
}

/** The recommendation score as "Fit 92" with a bar. The number says it; the bar only echoes it. */
function FitBar({ score }: { score: number }) {
  return (
    <View style={{ alignSelf: "stretch", gap: 3 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Eyebrow style={{ fontSize: 9 }}>Fit</Eyebrow>
        <Text style={{ fontFamily: FONT.sansBold, fontSize: 11, color: colors.textSecondary }}>{score}</Text>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: "rgba(255,255,255,0.08)" }}>
        <View style={{ width: `${score}%`, height: 4, borderRadius: 2, backgroundColor: colors.textSecondary }} />
      </View>
    </View>
  );
}

function PlayTopBar({ d, below }: { d: PlayData; below?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, zIndex: 10 }}>
      {glassAvailable() ? (
        <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor="rgba(10,15,10,0.4)" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(10,15,10,0.88)", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderDefault }]} />
      )}
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: below ? 8 : 10, flexDirection: "row", alignItems: "center", gap: 10, minHeight: insets.top + TOP_BAR }}>
        {d.team ? <TeamMark id={d.team.id} name={d.team.name} size={30} /> : null}
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 24, color: colors.textPrimary, textTransform: "uppercase" }}>
            Play
          </Text>
          {d.team ? (
            <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>
              {d.team.name}
              {d.isCaptain ? "  ·  Captain" : ""}
            </Text>
          ) : null}
        </View>
      </View>
      {below}
    </View>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { key: T; label: string; count?: number }[];
  onChange: (v: T) => void;
}) {
  return (
    <View role="tablist" style={{ flexDirection: "row", gap: 4, padding: 4, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.05)", borderWidth: 1, borderColor: colors.borderDefault }}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <PressBounce
            key={o.key}
            role="tab"
            aria-selected={on}
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.count !== undefined ? `${o.label}, ${o.count}` : o.label}
            onPress={() => {
              if (!on) tick();
              onChange(o.key);
            }}
            style={{
              flex: 1,
              minHeight: 38,
              borderRadius: 10,
              flexDirection: "row",
              gap: 6,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: on ? colors.surfaceContainerHighest : "transparent",
            }}
          >
            <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: on ? colors.textPrimary : colors.textSecondary }}>
              {o.label}
            </Text>
            {o.count !== undefined && o.count > 0 ? (
              <Text style={{ fontFamily: FONT.heading, fontSize: 16, color: on ? colors.textPrimary : colors.textMuted }}>{o.count}</Text>
            ) : null}
          </PressBounce>
        );
      })}
    </View>
  );
}

function Loading() {
  return <ActivityIndicator color={colors.brand} style={{ marginVertical: 18 }} />;
}

function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <View style={{ paddingHorizontal: 16, paddingVertical: 14, gap: 4 }}>
      <Text style={text.strong}>{title}</Text>
      {body ? <Text style={text.body}>{body}</Text> : null}
    </View>
  );
}

// ———————————————————————————————————————————— A: Matchday hub

export function PlayHub({ d }: { d: PlayData }) {
  const insets = useSafeAreaInsets();
  const now = useTicker(1000);
  const [side, setSide] = React.useState<ChallengeSide>("received");
  const list = side === "received" ? d.received : d.sent;
  const count = useCountUp(d.window ? (d.opponentsTotal ?? null) : null, { from: 0, durationMs: 700 });

  return (
    <View style={{ flex: 1 }}>
      <StadiumBackdrop lines />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + TOP_BAR + 16, paddingBottom: 32, paddingHorizontal: 16, gap: 22 }}
        scrollIndicatorInsets={{ top: TOP_BAR }}
        refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} tintColor={colors.brand} progressViewOffset={insets.top + TOP_BAR} />}
      >
        {/* The window as a scoreboard, with Play's one lime button. */}
        <Animated.View entering={FadeInDown.duration(400)}>
          <Card style={{ gap: 14, borderRadius: 22, padding: 18 }}>
            {d.windowsQuery.isPending ? (
              <Loading />
            ) : d.window ? (
              <>
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                  <Eyebrow>Your open window</Eyebrow>
                  <StatusChip kind="confirmed" label="Open" size="sm" />
                </View>
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between", gap: 12 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <BigNumber value={formatClock(d.window.startAt)} size={44} />
                    <Text style={text.strong}>{formatDay(d.window.startAt, now)}</Text>
                    <Text style={text.muted}>
                      until {formatClock(d.window.endAt)} · {FORMAT_LABEL[d.window.format]}
                    </Text>
                  </View>
                  {d.isCaptain ? (
                    <View style={{ alignItems: "flex-end" }}>
                      <BigNumber value={count == null ? "…" : String(count)} size={64} />
                      <Eyebrow>{d.opponentsTotal === 1 ? "opponent" : "opponents"}</Eyebrow>
                    </View>
                  ) : null}
                </View>
                {d.isCaptain ? <LimeButton label="Find an opponent" onPress={d.go.findOpponent} /> : null}
              </>
            ) : (
              <>
                <Eyebrow>Your window</Eyebrow>
                <BigNumber value="NO OPEN WINDOW" size={34} />
                <Text style={text.body}>
                  {d.isCaptain ? "Say when your Team can play, and FootConnect finds opponents for that time." : "Your Captain publishes the Team's windows."}
                </Text>
                {d.isCaptain ? <LimeButton label="Find an opponent" onPress={d.go.findOpponent} /> : null}
              </>
            )}
          </Card>
        </Animated.View>

        {/* Opponents as a strip of crests: each opens the Team card sheet. */}
        {d.window && d.isCaptain ? (
          <Animated.View entering={FadeInDown.delay(80).duration(400)} style={{ gap: 10 }}>
            <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
              <Text accessibilityRole="header" style={text.section}>Opponents</Text>
              <PressBounce accessibilityRole="link" onPress={d.go.findOpponent} hitSlop={8}>
                <Text style={text.link}>See all</Text>
              </PressBounce>
            </View>
            {d.opponentsLoading ? (
              <Loading />
            ) : d.opponents.length === 0 ? (
              <Card><Text style={text.body}>No opponents for this window yet. New ones appear as Teams publish.</Text></Card>
            ) : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 10 }}>
                {d.opponents.slice(0, 8).map((o, i) => (
                  <OpponentTile key={o.availabilityId} o={o} i={i} onPress={() => d.go.teamCard(o)} />
                ))}
              </ScrollView>
            )}
          </Animated.View>
        ) : null}

        {/* Challenges: Received and Sent. */}
        <Animated.View entering={FadeInDown.delay(160).duration(400)}>
          <Panel
            title="Challenges"
            trailing={
              <PressBounce accessibilityRole="link" onPress={() => d.go.allChallenges(side)} hitSlop={8}>
                <Text style={text.link}>All</Text>
              </PressBounce>
            }
          >
            <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
              <Segmented
                value={side}
                onChange={setSide}
                options={[
                  { key: "received", label: "Received", count: d.received.data?.total },
                  { key: "sent", label: "Sent", count: d.sent.data?.total },
                ]}
              />
            </View>
            {list.isPending ? (
              <Loading />
            ) : (list.data?.items.length ?? 0) === 0 ? (
              <Empty title={side === "received" ? "No challenges received" : "No challenges sent"} body={side === "sent" ? "Send one from an opponent's Team card." : undefined} />
            ) : (
              ordered(list.data!.items, d, now).slice(0, 4).map((c) => <ChallengeLine key={c.id} c={c} d={d} now={now} />)
            )}
          </Panel>
        </Animated.View>

        {/* Matches. */}
        <Animated.View entering={FadeInDown.delay(220).duration(400)}>
          <Panel
            title="Matches"
            count={d.matches.length || undefined}
            trailing={
              <PressBounce accessibilityRole="link" onPress={d.go.allMatches} hitSlop={8}>
                <Text style={text.link}>All</Text>
              </PressBounce>
            }
          >
            {d.matchesQuery.isPending ? (
              <Loading />
            ) : d.matches.length === 0 ? (
              <Empty title="No match scheduled" body="A match appears here once the Pitch Owner confirms its Booking." />
            ) : (
              d.matches.slice(0, 3).map((m) => <MatchLine key={m.id} m={m} d={d} now={now} />)
            )}
          </Panel>
        </Animated.View>

        {/* Windows. */}
        <Animated.View entering={FadeInDown.delay(280).duration(400)}>
          <Panel title="Availability" count={d.open.length || undefined}>
            {d.open.map((w) => (
              <PressBounce
                key={w.id}
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`Window ${formatWhenRange(w.startAt, w.endAt, now)}, ${FORMAT_LABEL[w.format]}, ${d.counts.get(w.id) ?? 0} opponents`}
                onPress={() => d.go.windowOpponents(w)}
                style={styles.row}
              >
                <Icon as={Clock} aria-hidden color={colors.textSecondary} size={18} />
                <View style={{ flex: 1 }}>
                  <Text style={text.strong}>{formatWhenRange(w.startAt, w.endAt, now)}</Text>
                  <Text style={text.muted}>{FORMAT_LABEL[w.format]}</Text>
                </View>
                <BigNumber value={String(d.counts.get(w.id) ?? "–")} size={22} />
                <Icon as={ChevronRight} aria-hidden color={colors.textMuted} size={18} />
              </PressBounce>
            ))}
            <View style={{ flexDirection: "row", gap: 10, padding: 12 }}>
              {d.isCaptain ? <GhostButton label="New window" icon={CalendarPlus} onPress={d.go.newWindow} style={{ flex: 1 }} /> : null}
              {d.past.length > 0 ? <GhostButton label={`Past · ${d.past.length}`} icon={History} onPress={d.go.pastWindows} style={{ flex: 1 }} /> : null}
            </View>
          </Panel>
        </Animated.View>
      </ScrollView>
      <PlayTopBar d={d} />
    </View>
  );
}

// ———————————————————————————————————————————— B: Fixtures board

type Board = "opponents" | "challenges" | "matches";

export function PlayBoard({ d }: { d: PlayData }) {
  const insets = useSafeAreaInsets();
  const now = useTicker(1000);
  const [board, setBoard] = React.useState<Board>("opponents");
  const all = [...(d.received.data?.items ?? []), ...(d.sent.data?.items ?? [])];
  const groups = groupChallenges(all, d, now);
  const toAnswer = groups.answer.length;
  const headerH = insets.top + TOP_BAR + 58;

  return (
    <View style={{ flex: 1 }}>
      <StadiumBackdrop lines />
      <ScrollView
        contentContainerStyle={{ paddingTop: headerH + 14, paddingBottom: d.isCaptain ? 110 : 32, paddingHorizontal: 16, gap: 16 }}
        scrollIndicatorInsets={{ top: headerH }}
        refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} tintColor={colors.brand} progressViewOffset={headerH} />}
      >
        {board === "opponents" ? (
          <Animated.View key="opp" entering={FadeInDown.duration(320)} style={{ gap: 14 }}>
            {d.open.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}>
                {d.open.map((w) => {
                  const on = w.id === d.window?.id;
                  return (
                    <PressBounce
                      key={w.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`Window ${formatWhenRange(w.startAt, w.endAt, now)}, ${d.counts.get(w.id) ?? 0} opponents`}
                      onPress={() => {
                        tick();
                        d.setWindowId(w.id);
                      }}
                      style={[styles.windowChip, on && { borderColor: colors.textPrimary, backgroundColor: colors.surfaceContainerHighest }]}
                    >
                      <Text style={[text.strong, { fontSize: 14 }]}>{formatDay(w.startAt, now)}</Text>
                      <Text style={[text.muted, { fontSize: 12 }]}>
                        {formatClock(w.startAt)}–{formatClock(w.endAt)} · {FORMAT_LABEL[w.format]}
                      </Text>
                      <Text style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textPrimary }}>
                        {d.counts.get(w.id) ?? "–"} <Text style={[text.muted, { fontSize: 11 }]}>opponents</Text>
                      </Text>
                    </PressBounce>
                  );
                })}
                {d.isCaptain ? (
                  <PressBounce accessibilityRole="button" onPress={d.go.newWindow} style={[styles.windowChip, { justifyContent: "center", alignItems: "center", minWidth: 96 }]}>
                    <Icon as={CalendarPlus} aria-hidden color={colors.textPrimary} size={20} />
                    <Text style={[text.strong, { fontSize: 13 }]}>New window</Text>
                  </PressBounce>
                ) : null}
              </ScrollView>
            ) : null}

            {d.windowsQuery.isPending ? (
              <Loading />
            ) : !d.window ? (
              <Card style={{ gap: 8 }}>
                <BigNumber value="NO OPEN WINDOW" size={30} />
                <Text style={text.body}>
                  {d.isCaptain ? "Publish a window and the board fills with opponents for it." : "Your Captain publishes the Team's windows."}
                </Text>
              </Card>
            ) : d.opponentsLoading ? (
              <Loading />
            ) : d.opponents.length === 0 ? (
              <Card><Text style={text.body}>No opponents for this window yet.</Text></Card>
            ) : (
              <View style={{ gap: 10 }}>
                {d.opponents.map((o, i) => (
                  <Animated.View key={o.availabilityId} entering={FadeInDown.delay(i * 50).duration(320)} layout={LinearTransition}>
                    <PressBounce
                      scaleTo={0.98}
                      accessibilityRole="button"
                      accessibilityLabel={`Number ${i + 1}, ${o.team.name}, ${Math.round(o.team.elo)} Elo, ${distanceWords(o.distanceKm)}, fit ${o.score}. Open the Team card`}
                      onPress={() => d.go.teamCard(o)}
                      style={styles.oppCard}
                    >
                      <Text style={{ width: 26, fontFamily: FONT.heading, fontSize: 22, color: colors.textMuted }}>{i + 1}</Text>
                      <TeamMark id={o.team.id} name={o.team.name} size={42} />
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text numberOfLines={1} style={text.rowTitle}>{o.team.name}</Text>
                        <Text numberOfLines={1} style={text.muted}>
                          {distanceWords(o.distanceKm)} · {reliabilityWords(o.reliability).headline}
                        </Text>
                        <View style={{ width: 120 }}>
                          <FitBar score={o.score} />
                        </View>
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <BigNumber value={String(Math.round(o.team.elo))} size={28} />
                        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textMuted }}>
                          {Math.round(Math.abs(o.eloDifference)) === 0 ? "Level with you" : `${Math.round(Math.abs(o.eloDifference))} Elo apart`}
                        </Text>
                      </View>
                    </PressBounce>
                  </Animated.View>
                ))}
              </View>
            )}
          </Animated.View>
        ) : null}

        {board === "challenges" ? (
          <Animated.View key="ch" entering={FadeInDown.duration(320)} style={{ gap: 16 }}>
            {d.received.isPending || d.sent.isPending ? <Loading /> : null}
            <ChallengeGroup title="Needs your answer" items={groups.answer} d={d} now={now} />
            <ChallengeGroup title="Accepted" items={groups.accepted} d={d} now={now} />
            <ChallengeGroup title="Waiting for them" items={groups.waiting} d={d} now={now} />
            <ChallengeGroup title="Earlier" items={groups.closed} d={d} now={now} />
            {all.length === 0 && !d.received.isPending ? (
              <Card><Text style={text.body}>No challenges yet. Send one from an opponent's Team card.</Text></Card>
            ) : null}
            <View style={{ flexDirection: "row", gap: 10 }}>
              <GhostButton label="All received" onPress={() => d.go.allChallenges("received")} style={{ flex: 1 }} />
              <GhostButton label="All sent" onPress={() => d.go.allChallenges("sent")} style={{ flex: 1 }} />
            </View>
          </Animated.View>
        ) : null}

        {board === "matches" ? (
          <Animated.View key="m" entering={FadeInDown.duration(320)} style={{ gap: 16 }}>
            {d.matchesQuery.isPending ? (
              <Loading />
            ) : d.matches.length === 0 ? (
              <Card><Text style={text.body}>No match scheduled. A match appears here once the Pitch Owner confirms its Booking.</Text></Card>
            ) : (
              byDay(d.matches, now).map(([day, ms]) => (
                <View key={day} style={{ gap: 8 }}>
                  <Eyebrow style={{ color: colors.textSecondary }}>{day}</Eyebrow>
                  {ms.map((m) => (
                    <MatchLine key={m.id} m={m} d={d} now={now} big />
                  ))}
                </View>
              ))
            )}
            <GhostButton label="All matches" onPress={d.go.allMatches} />
          </Animated.View>
        ) : null}
      </ScrollView>

      <PlayTopBar
        d={d}
        below={
          <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
            <Segmented
              value={board}
              onChange={setBoard}
              options={[
                { key: "opponents", label: "Opponents", count: d.window ? d.opponentsTotal : undefined },
                { key: "challenges", label: "Challenges", count: toAnswer || undefined },
                { key: "matches", label: "Matches", count: d.matches.length || undefined },
              ]}
            />
          </View>
        }
      />
      {d.isCaptain ? (
        <Dock>
          <LimeButton label="Find an opponent" onPress={d.go.findOpponent} />
        </Dock>
      ) : null}
    </View>
  );
}

function ChallengeGroup({ title, items, d, now }: { title: string; items: MatchChallengeSummary[]; d: PlayData; now: Date }) {
  if (items.length === 0) return null;
  return (
    <Panel title={title} count={items.length}>
      {items.map((c) => (
        <ChallengeLine key={c.id} c={c} d={d} now={now} />
      ))}
    </Panel>
  );
}

function groupChallenges(all: MatchChallengeSummary[], d: PlayData, now: Date) {
  const g = { answer: [] as MatchChallengeSummary[], accepted: [] as MatchChallengeSummary[], waiting: [] as MatchChallengeSummary[], closed: [] as MatchChallengeSummary[] };
  for (const c of all) {
    const side = challengeSide(c, d.myTeamIds);
    const pending = c.status === "PENDING" && Date.parse(c.responseDeadline) > now.getTime();
    if (pending && side === "received") g.answer.push(c);
    else if (pending) g.waiting.push(c);
    // An accepted challenge whose time has passed was played (or lapsed): it belongs with the earlier ones.
    else if (c.status === "ACCEPTED" && Date.parse(c.endAt) > now.getTime()) g.accepted.push(c);
    else g.closed.push(c);
  }
  g.answer.sort((a, b) => Date.parse(a.responseDeadline) - Date.parse(b.responseDeadline));
  g.accepted.sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  g.closed = g.closed.sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt)).slice(0, 3);
  return g;
}

/** Waiting for an answer first, then upcoming accepted ones, then the rest, newest first. */
function ordered(items: MatchChallengeSummary[], d: PlayData, now: Date) {
  const g = groupChallenges(items, d, now);
  return [...g.answer, ...g.waiting, ...g.accepted, ...g.closed];
}

function byDay(ms: MatchSummary[], now: Date): [string, MatchSummary[]][] {
  const out = new Map<string, MatchSummary[]>();
  for (const m of ms) {
    const k = formatDay(m.startAt, now);
    out.set(k, [...(out.get(k) ?? []), m]);
  }
  return [...out.entries()];
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
  dir: { fontFamily: FONT.sansBold, fontSize: 10, letterSpacing: 1, color: colors.textMuted },
  oppTile: {
    width: 132,
    padding: 12,
    gap: 6,
    alignItems: "center",
    borderRadius: 18,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  oppCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
  },
  windowChip: {
    minWidth: 150,
    padding: 12,
    gap: 2,
    borderRadius: 14,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  fixtureBig: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
});
