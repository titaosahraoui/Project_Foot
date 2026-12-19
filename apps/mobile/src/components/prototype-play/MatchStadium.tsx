/**
 * PROTOTYPE: the Match page in the Stadium direction, two compositions.
 *  A "Scoreboard": one page under a scoreboard. Both crests, the kick-off clock or the score, then
 *    the lineup deadline draining, both lineups side by side, the Booking and the timeline. After
 *    verification the Elo change counts up. The state's one action is docked above the tab bar.
 *  B "Match centre": a slim scoreboard, then Overview, Lineups, Booking and Timeline as tabs.
 *    The action sits in Overview, next to the line that explains it.
 * Dispute stays an outline button: it is never the lime one.
 */
import type { MatchLineupSnapshot } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Banknote, Clock, MapPin, Navigation, Shirt, Users } from "lucide-react-native";
import * as React from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming, ZoomIn } from "react-native-reanimated";
import { ConfirmDialog } from "@/components/screen";
import { Icon } from "@/components/ui/icon";
import { LineupRows, MatchLineupEditor, MatchTimeline } from "../match";
import { FORMAT_LABEL, PAYMENT_LABEL } from "../../lib/booking-flow";
import { eloChangeWords, matchMinutes, matchPlaceWords } from "../../lib/match-page";
import { formatDzd } from "../../lib/money";
import { formatClock, formatDay, formatDuration, formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { PressBounce, tick, useCountUp } from "../prototype-shell/motion";
import { BigNumber, Delta, Eyebrow, GhostButton, LimeButton, Panel } from "../prototype-shell/parts";
import { TeamMark } from "../prototype-shell/TeamMark";
import { Card, countdownText, DeadlineBar, errorText, PageTopBar, Problem, StadiumPage, StatusChip, text, useTicker, Versus } from "./kit";
import type { MatchModel } from "./useMatchModel";

// ———————————————————————————————————————————— shared

function Overlays({ m }: { m: MatchModel }) {
  return (
    <>
      {m.viewerIsCaptain ? (
        <MatchLineupEditor
          match={m.match}
          open={m.lineupOpen}
          onClose={() => m.setLineupOpen(false)}
          captainTeamId={m.captainTeamId}
          captainTeamName={m.captainTeamName}
          currentCaptainSnapshot={m.captainSnapshot}
        />
      ) : null}
      <ConfirmDialog
        open={m.confirmCancel}
        onOpenChange={m.setConfirmCancel}
        title="Cancel the Booking?"
        description="The match is called off for both Teams."
        confirmLabel="Cancel the Booking"
        onConfirm={() => m.cancelBooking.mutate()}
      />
    </>
  );
}

function PrimaryButton({ m }: { m: MatchModel }) {
  if (!m.primary) return null;
  return m.primary.action === "dispute" ? (
    <GhostButton label={m.primary.label} onPress={m.runPrimary} />
  ) : (
    <LimeButton label={m.primary.label} onPress={m.runPrimary} />
  );
}

/** "LIVE" with a dot that pulses. Reduce Motion keeps the dot still; the word always says it. */
function Live() {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  React.useEffect(() => {
    if (!reduce) o.value = withRepeat(withSequence(withTiming(0.25, { duration: 700 }), withTiming(1, { duration: 700 })), -1);
  }, [reduce, o]);
  const dot = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Animated.View style={[{ width: 9, height: 9, borderRadius: 5, backgroundColor: colors.alert }, dot]} />
      <BigNumber value="LIVE" size={30} />
    </View>
  );
}

/** What sits between the crests: the kick-off, LIVE, the agreed score, or dashes while it waits. */
function Middle({ m, now, size = 52 }: { m: MatchModel; now: Date; size?: number }) {
  const s = m.view.state;
  if (m.final) {
    return (
      <Animated.View entering={ZoomIn.springify().damping(12)} accessible accessibilityLabel={`Score ${m.final.homeScore} to ${m.final.awayScore}`} style={{ alignItems: "center" }}>
        <BigNumber value={`${m.final.homeScore}–${m.final.awayScore}`} size={size} />
        <Eyebrow style={{ fontSize: 10 }}>Full time</Eyebrow>
      </Animated.View>
    );
  }
  if (s === "playing") return <Live />;
  if (s === "upcoming" || s === "cancelled") {
    const left = countdownText(m.match.startAt, now);
    return (
      <View style={{ alignItems: "center" }}>
        <BigNumber value={formatClock(m.match.startAt)} size={size * 0.75} color={s === "cancelled" ? colors.textMuted : colors.textPrimary} />
        <Text style={[text.muted, { fontSize: 12 }]}>{formatDay(m.match.startAt, now)}</Text>
        {left && s === "upcoming" ? <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11.5, color: colors.textSecondary }}>in {left}</Text> : null}
      </View>
    );
  }
  return (
    <View accessible accessibilityLabel="No score yet" style={{ alignItems: "center" }}>
      <BigNumber value="–  –" size={size * 0.8} color={colors.textMuted} />
      <Eyebrow style={{ fontSize: 10 }}>Full time</Eyebrow>
    </View>
  );
}

/** After verification: the outcome, the Elo change and the new Elo, counting up. */
function EloResult({ m, compact = false }: { m: MatchModel; compact?: boolean }) {
  const e = m.ratingEntry;
  const shown = useCountUp(e ? e.ratingAfter : null, { from: e ? e.ratingAfter - e.ratingChange : undefined, durationMs: 1400 });
  if (m.view.state !== "verified" || !m.side || !m.final) return null;
  const mine = m.side === "home" ? m.final.homeScore : m.final.awayScore;
  const theirs = m.side === "home" ? m.final.awayScore : m.final.homeScore;
  const outcome = mine > theirs ? "WIN" : mine < theirs ? "LOSS" : "DRAW";
  const tone = mine > theirs ? colors.win : mine < theirs ? colors.loss : colors.draw;
  return (
    <Card
      accent={mine > theirs}
      style={{ gap: 10 }}
    >
      <View
        accessible
        accessibilityLabel={`${outcome.toLowerCase()}. ${e ? `${eloChangeWords(e.ratingChange)}, now ${e.ratingAfter}` : "Elo change coming"}`}
        style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}
      >
        <View>
          <Eyebrow>Verified result</Eyebrow>
          <Animated.View entering={ZoomIn.delay(150).springify().damping(10)}>
            <BigNumber value={outcome} size={compact ? 40 : 56} color={tone} />
          </Animated.View>
        </View>
        <View style={{ alignItems: "flex-end" }}>
          <Eyebrow>Team Elo</Eyebrow>
          <BigNumber value={e ? String(shown ?? e.ratingAfter) : m.ratingLoading ? "…" : "—"} size={compact ? 40 : 56} />
          {e ? (
            <Animated.View entering={FadeIn.delay(1100)}>
              <Delta value={e.ratingChange} size={15} />
            </Animated.View>
          ) : null}
        </View>
      </View>
    </Card>
  );
}

function LineupColumn({ name, id, snap, align }: { name: string; id: string; snap: MatchLineupSnapshot | null | undefined; align: "left" | "right" }) {
  const right = align === "right";
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <View style={{ flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 8 }}>
        <TeamMark id={id} name={name} size={24} />
        <Text numberOfLines={1} style={[text.strong, { flex: 1, textAlign: right ? "right" : "left", fontSize: 14 }]}>{name}</Text>
      </View>
      {snap ? (
        <>
          <Eyebrow style={{ fontSize: 9.5, textAlign: right ? "right" : "left" }}>{snap.formationCode}</Eyebrow>
          {[...snap.players].sort((a, b) => a.sortOrder - b.sortOrder).map((p) => (
            <View
              key={p.id}
              accessible
              accessibilityLabel={`${p.positionCode}, ${p.displayName}`}
              style={{ flexDirection: right ? "row-reverse" : "row", alignItems: "center", gap: 8 }}
            >
              <View style={styles.pos}>
                <Text style={{ fontFamily: FONT.heading, fontSize: 13, color: colors.textPrimary }}>{p.positionCode}</Text>
              </View>
              <Text numberOfLines={1} style={[text.body, { flex: 1, fontSize: 14, textAlign: right ? "right" : "left" }]}>{p.displayName}</Text>
            </View>
          ))}
        </>
      ) : (
        <Text style={[text.muted, { textAlign: right ? "right" : "left" }]}>No lineup yet</Text>
      )}
    </View>
  );
}

function Lineups({ m }: { m: MatchModel }) {
  if (m.lineupsError) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={text.body}>Couldn't load the lineups.</Text>
        <GhostButton label="Try again" onPress={m.retryLineups} />
      </View>
    );
  }
  return (
    <View style={{ flexDirection: "row", gap: 14 }}>
      <LineupColumn name={m.match.homeTeam.name} id={m.match.homeTeamId} snap={m.lineups?.homeTeam.current} align="left" />
      <View style={{ width: 1, backgroundColor: colors.borderSubtle }} />
      <LineupColumn name={m.match.awayTeam.name} id={m.match.awayTeamId} snap={m.lineups?.awayTeam.current} align="right" />
    </View>
  );
}

function BookingFacts({ m, now }: { m: MatchModel; now: Date }) {
  const x = m.match;
  return (
    <View style={{ gap: 12 }}>
      <Fact icon={MapPin} label="Pitch" value={matchPlaceWords(x.pitch)} />
      <Fact icon={Clock} label="Slot" value={formatWhenRange(x.startAt, x.endAt, now)} />
      <Fact icon={Users} label="Game Option" value={`${FORMAT_LABEL[x.format]} · ${formatDuration(matchMinutes(x))}`} />
      <Fact icon={Banknote} label="Price" value={`${formatDzd(x.priceAmountMinor)} · ${PAYMENT_LABEL[x.paymentStatus]}`} />
      <GhostButton label="Directions" icon={Navigation} onPress={m.directions} />
      {x.viewerActions.canCancel ? (
        <GhostButton label={m.cancelBooking.isPending ? "Cancelling…" : "Cancel the Booking"} onPress={() => m.setConfirmCancel(true)} />
      ) : null}
      <Problem title={m.cancelBooking.isError ? "Couldn't cancel the Booking" : null} detail={errorText(m.cancelBooking.error)} />
    </View>
  );
}

function Fact({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>["as"]; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value.split(" · ").join(", ")}`} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: colors.surfaceContainerHighest, alignItems: "center", justifyContent: "center" }}>
        <Icon as={icon} aria-hidden color={colors.textSecondary} size={16} />
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <Eyebrow style={{ fontSize: 10 }}>{label}</Eyebrow>
        <Text style={text.strong}>{value}</Text>
      </View>
    </View>
  );
}

function LineupDeadline({ m, now }: { m: MatchModel; now: Date }) {
  const deadline = m.match.viewerActions.lineupDeadline;
  if (m.view.state !== "upcoming" || !deadline) return null;
  return (
    <DeadlineBar label="Lineup locks in" deadline={deadline} from={m.match.createdAt} now={now} passedText="Lineup locked" />
  );
}

// ———————————————————————————————————————————— A: Scoreboard

export function MatchScoreboard({ m }: { m: MatchModel }) {
  const now = useTicker(1000);
  const x = m.match;
  const dockable = m.primary || m.view.state === "upcoming";
  return (
    <StadiumPage
      topBar={<PageTopBar title="Match" subtitle={`${FORMAT_LABEL[x.format]} · ${x.pitch.name}`} />}
      scroll={{ refreshControl: <RefreshControl refreshing={m.refreshing} onRefresh={m.refresh} tintColor={colors.brand} /> }}
      dock={
        dockable ? (
          <>
            <PrimaryButton m={m} />
            {m.view.state === "upcoming" && !m.primary ? <GhostButton label="Directions" icon={Navigation} onPress={m.directions} /> : null}
          </>
        ) : undefined
      }
    >
      <Animated.View entering={FadeInDown.duration(380)}>
        <Card style={{ gap: 14, borderRadius: 24, paddingVertical: 20 }}>
          <View style={{ alignItems: "center" }}>
            <StatusChip kind={m.view.status.kind} label={m.view.status.label} size="lg" />
          </View>
          <Versus
            size={68}
            home={{ id: x.homeTeamId, name: x.homeTeam.name, tag: m.side === "home" ? "You" : "Home" }}
            away={{ id: x.awayTeamId, name: x.awayTeam.name, tag: m.side === "away" ? "You" : "Away" }}
            middle={<Middle m={m} now={now} />}
          />
          <Text style={[text.body, { textAlign: "center" }]}>{m.view.line}</Text>
          {m.view.state === "upcoming" && m.match.viewerActions.lineupDeadline ? (
            <View style={{ borderTopWidth: 1, borderTopColor: colors.borderSubtle, paddingTop: 12 }}>
              <LineupDeadline m={m} now={now} />
            </View>
          ) : null}
        </Card>
      </Animated.View>

      <EloResult m={m} />

      <Animated.View entering={FadeInDown.delay(80).duration(380)}>
        <Panel
          title="Lineups"
          trailing={
            m.viewerIsCaptain && m.match.viewerActions.canSubmitLineup && m.primary?.action !== "lineup" ? (
              <PressBounce accessibilityRole="button" onPress={() => m.setLineupOpen(true)} hitSlop={8}>
                <Text style={text.link}>Change</Text>
              </PressBounce>
            ) : null
          }
        >
          <View style={{ padding: 16, paddingTop: 4 }}>
            <Lineups m={m} />
          </View>
        </Panel>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(140).duration(380)}>
        <Panel title="Booking">
          <View style={{ padding: 16, paddingTop: 4 }}>
            <BookingFacts m={m} now={now} />
          </View>
        </Panel>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200).duration(380)}>
        <Panel title="Timeline">
          <View style={{ padding: 16, paddingTop: 4 }}>
            <MatchTimeline steps={m.steps} />
          </View>
        </Panel>
      </Animated.View>
      <Overlays m={m} />
    </StadiumPage>
  );
}

// ———————————————————————————————————————————— B: Match centre

type Tab = "overview" | "lineups" | "booking" | "timeline";

export function MatchCentre({ m }: { m: MatchModel }) {
  const now = useTicker(1000);
  const x = m.match;
  const [tab, setTab] = React.useState<Tab>("overview");
  const tabs: { key: Tab; label: string }[] = [
    { key: "overview", label: "Overview" },
    { key: "lineups", label: "Lineups" },
    { key: "booking", label: "Booking" },
    { key: "timeline", label: "Timeline" },
  ];
  return (
    <StadiumPage
      topBar={<PageTopBar title={`${x.homeTeam.name} v ${x.awayTeam.name}`} subtitle={formatWhenRange(x.startAt, x.endAt, now)} />}
      scroll={{ refreshControl: <RefreshControl refreshing={m.refreshing} onRefresh={m.refresh} tintColor={colors.brand} />, stickyHeaderIndices: [1] }}
      contentStyle={{ gap: 14 }}
    >
      {/* Slim scoreboard. */}
      <View style={styles.slim}>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <TeamMark id={x.homeTeamId} name={x.homeTeam.name} size={36} />
          <Text numberOfLines={2} style={[text.strong, { flex: 1, fontSize: 14 }]}>{x.homeTeam.name}</Text>
        </View>
        <View style={{ minWidth: 86, alignItems: "center" }}>
          <Middle m={m} now={now} size={38} />
        </View>
        <View style={{ flex: 1, flexDirection: "row-reverse", alignItems: "center", gap: 8 }}>
          <TeamMark id={x.awayTeamId} name={x.awayTeam.name} size={36} />
          <Text numberOfLines={2} style={[text.strong, { flex: 1, fontSize: 14, textAlign: "right" }]}>{x.awayTeam.name}</Text>
        </View>
      </View>

      {/* Sticky tabs. */}
      <View style={{ backgroundColor: colors.bgBase, paddingVertical: 6 }}>
        <View role="tablist" style={{ flexDirection: "row", borderBottomWidth: 1, borderBottomColor: colors.borderSubtle }}>
          {tabs.map((t) => {
            const on = t.key === tab;
            return (
              <PressBounce
                key={t.key}
                role="tab"
                aria-selected={on}
                accessibilityState={{ selected: on }}
                onPress={() => {
                  if (!on) tick();
                  setTab(t.key);
                }}
                style={{ flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: on ? colors.textPrimary : "transparent", marginBottom: -1 }}
              >
                <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: on ? colors.textPrimary : colors.textMuted }}>{t.label}</Text>
              </PressBounce>
            );
          })}
        </View>
      </View>

      {tab === "overview" ? (
        <Animated.View key="o" entering={FadeIn.duration(220)} style={{ gap: 14 }}>
          <Card style={{ gap: 12 }}>
            <StatusChip kind={m.view.status.kind} label={m.view.status.label} />
            <Text style={[text.strong, { fontSize: 17, lineHeight: 23 }]}>{m.view.line}</Text>
            <LineupDeadline m={m} now={now} />
            <PrimaryButton m={m} />
          </Card>
          <EloResult m={m} compact />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Stat label="Kick-off" value={formatClock(x.startAt)} />
            <Stat label="Format" value={FORMAT_LABEL[x.format] ?? x.format} />
            <Stat label="Length" value={formatDuration(matchMinutes(x))} />
          </View>
          <PressBounce accessibilityRole="button" accessibilityLabel={`Directions to ${x.pitch.name}`} onPress={m.directions} style={[styles.slim, { gap: 12 }]}>
            <Icon as={MapPin} aria-hidden color={colors.textSecondary} size={20} />
            <View style={{ flex: 1 }}>
              <Text style={text.strong}>{x.pitch.name}</Text>
              <Text numberOfLines={1} style={text.muted}>{x.pitch.address ?? "Directions"}</Text>
            </View>
            <Icon as={Navigation} aria-hidden color={colors.textLink} size={18} />
          </PressBounce>
          {m.viewerIsCaptain && x.viewerActions.canSubmitLineup && m.primary?.action !== "lineup" ? (
            <GhostButton label="Change lineup" icon={Shirt} onPress={() => m.setLineupOpen(true)} />
          ) : null}
        </Animated.View>
      ) : null}
      {tab === "lineups" ? (
        <Animated.View key="l" entering={FadeIn.duration(220)} style={{ gap: 14 }}>
          <Card style={{ gap: 14 }}>
            <LineupRows teamName={x.homeTeam.name} snapshot={m.lineups?.homeTeam.current ?? null} />
            <LineupRows teamName={x.awayTeam.name} snapshot={m.lineups?.awayTeam.current ?? null} />
          </Card>
          {m.viewerIsCaptain && x.viewerActions.canSubmitLineup ? (
            <GhostButton label="Set lineup" icon={Shirt} onPress={() => m.setLineupOpen(true)} />
          ) : null}
        </Animated.View>
      ) : null}
      {tab === "booking" ? (
        <Animated.View key="b" entering={FadeIn.duration(220)}>
          <Card>
            <BookingFacts m={m} now={now} />
          </Card>
        </Animated.View>
      ) : null}
      {tab === "timeline" ? (
        <Animated.View key="t" entering={FadeIn.duration(220)}>
          <Card>
            <MatchTimeline steps={m.steps} />
          </Card>
        </Animated.View>
      ) : null}
      <Overlays m={m} />
    </StadiumPage>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={[styles.slim, { flex: 1, flexDirection: "column", alignItems: "flex-start", gap: 2, padding: 12 }]}>
      <Eyebrow style={{ fontSize: 9.5 }}>{label}</Eyebrow>
      <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pos: {
    minWidth: 34,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceContainerHighest,
  },
  slim: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
});
