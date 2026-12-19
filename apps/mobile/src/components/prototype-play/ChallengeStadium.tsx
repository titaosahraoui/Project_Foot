/**
 * PROTOTYPE: the Challenge page in the Stadium direction, two compositions.
 *  A "Versus": the two crests face to face, the status as a chip, the deadline as a countdown that
 *    drains, and the page's one lime button docked above the tab bar: Accept while it waits for
 *    your answer, Book a Pitch once it's accepted and it's yours to book.
 *  B "Ticket": the challenge as a match ticket. Kick-off, Format, area and deadline are its fields,
 *    the Teams sit on the stub, and the commands are printed on the ticket itself.
 * In both, Decline and Cancel are outline buttons that ask first, and the status is a word plus an icon.
 */
import { colors } from "@footconnect/ui";
import { CalendarPlus, Clock, MapPin, MessageSquareQuote, Users } from "lucide-react-native";
import * as React from "react";
import { RefreshControl, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, ZoomIn } from "react-native-reanimated";
import { ConfirmDialog } from "@/components/screen";
import { Icon } from "@/components/ui/icon";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { challengeHeading } from "../../lib/challenge-words";
import { radiusWords } from "../../lib/place-words";
import { formatClock, formatDay, formatWhen, formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { BigNumber, Eyebrow, GhostButton, LimeButton } from "../prototype-shell/parts";
import { TeamMark } from "../prototype-shell/TeamMark";
import { Card, countdownText, DeadlineBar, errorText, PageTopBar, Problem, StadiumPage, StatusChip, text, useTicker, Versus } from "./kit";
import type { ChallengeModel } from "./useChallengeModel";

type Confirm = "decline" | "cancel" | null;

function Confirms({ m, confirm, setConfirm }: { m: ChallengeModel; confirm: Confirm; setConfirm: (c: Confirm) => void }) {
  const other = m.theirs.name;
  return (
    <>
      <ConfirmDialog
        open={confirm === "decline"}
        onOpenChange={(o) => setConfirm(o ? "decline" : null)}
        title={`Decline the challenge from ${other}?`}
        confirmLabel="Decline"
        onConfirm={() => m.command.mutate("decline")}
      />
      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(o) => setConfirm(o ? "cancel" : null)}
        title={`Cancel the challenge to ${other}?`}
        description={`${other} can no longer accept it.`}
        confirmLabel="Cancel challenge"
        onConfirm={() => m.command.mutate("cancel")}
      />
    </>
  );
}

/** What the page's lime button is, if it has one. Only one ever shows. */
function primaryOf(m: ChallengeModel): { label: string; run: () => void } | null {
  if (m.actions.includes("ACCEPT")) return { label: m.command.isPending ? "Accepting…" : "Accept", run: () => m.command.mutate("accept") };
  if (m.accepted && (m.bookingView.actions.book || m.bookingView.actions.bookAgain)) {
    return { label: m.bookingView.actions.bookAgain ? "Book again" : "Book a Pitch", run: m.go.book };
  }
  return null;
}

function AcceptedBurst({ m }: { m: ChallengeModel }) {
  if (!m.justAccepted) return null;
  return (
    <Animated.View entering={ZoomIn.springify().damping(11)} style={{ alignItems: "center", gap: 4, paddingVertical: 6 }}>
      <BigNumber value="CHALLENGE ACCEPTED" size={30} color={colors.textPrimary} />
      <Text style={text.body}>{m.whoBooks}.</Text>
    </Animated.View>
  );
}

function BookingCard({ m, now }: { m: ChallengeModel; now: Date }) {
  if (!m.accepted) return null;
  const v = m.bookingView;
  const d = v.details;
  return (
    <Card style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text accessibilityRole="header" style={text.section}>Booking</Text>
        {m.bookingLoading ? null : <StatusChip kind={m.bookingWords.kind} label={m.bookingWords.label} size="sm" />}
      </View>
      {m.bookingLoading ? null : (
        <>
          {d ? (
            <View style={{ gap: 4 }}>
              <Text style={text.strong}>{d.pitchName ?? "Pitch"}</Text>
              <Text style={text.muted}>{formatWhenRange(d.startAt, d.endAt, now)}</Text>
            </View>
          ) : null}
          <Text style={text.body}>{m.bookingWords.line}</Text>
          {!m.bookingUnderway && m.challenge.bookingDeadline ? (
            <DeadlineBar
              label={v.actions.book || v.actions.bookAgain ? "Book by" : "Booking closes"}
              deadline={m.challenge.bookingDeadline}
              from={m.challenge.respondedAt ?? m.challenge.createdAt}
              now={now}
              passedText="Deadline passed"
            />
          ) : null}
          {v.status === "waiting-for-owner" && v.timeLeftMs !== undefined ? (
            <Text style={text.muted}>The Pitch Owner answers within {countdownText(new Date(now.getTime() + v.timeLeftMs).toISOString(), now) ?? "moments"}.</Text>
          ) : null}
          {v.actions.cancel ? (
            <GhostButton
              label={m.cancelBooking.isPending ? "Cancelling…" : "Cancel the Booking"}
              onPress={() => m.booking && m.cancelBooking.mutate(m.booking.id)}
            />
          ) : null}
          <Problem title={m.cancelBooking.isError ? "Couldn't cancel the Booking" : null} detail={errorText(m.cancelBooking.error)} />
        </>
      )}
    </Card>
  );
}

// ———————————————————————————————————————————— A: Versus

export function ChallengeVersus({ m }: { m: ChallengeModel }) {
  const now = useTicker(1000);
  const [confirm, setConfirm] = React.useState<Confirm>(null);
  const c = m.challenge;
  const primary = primaryOf(m);
  const pending = c.status === "PENDING" && Date.parse(c.responseDeadline) > now.getTime();
  const gap = Math.round(m.mine.elo - m.theirs.elo);

  return (
    <StadiumPage
      topBar={<PageTopBar title="Challenge" subtitle={challengeHeading(c, m.side)} />}
      scroll={{ refreshControl: <RefreshControl refreshing={m.refreshing} onRefresh={m.refresh} tintColor={colors.brand} /> }}
      dock={
        primary || m.actions.includes("DECLINE") || m.actions.includes("CANCEL") ? (
          <>
            {primary ? <LimeButton label={primary.label} onPress={primary.run} /> : null}
            {m.actions.includes("DECLINE") ? <GhostButton label="Decline" onPress={() => setConfirm("decline")} /> : null}
            {m.actions.includes("CANCEL") ? <GhostButton label="Cancel challenge" onPress={() => setConfirm("cancel")} /> : null}
          </>
        ) : undefined
      }
    >
      <Animated.View entering={FadeInDown.duration(380)}>
        <Card style={{ gap: 16, borderRadius: 24, paddingVertical: 20 }}>
          <View style={{ alignItems: "center", gap: 8 }}>
            <StatusChip kind={m.status.kind} label={m.status.label} size="lg" />
            {m.status.line !== m.status.label ? <Text style={[text.body, { textAlign: "center" }]}>{m.status.line}</Text> : null}
          </View>
          <Versus
            size={68}
            home={{ ...c.challengerTeam, tag: m.side === "sent" ? "You" : "Challenger" }}
            away={{ ...c.opponentTeam, tag: m.side === "received" ? "You" : "Opponent" }}
            middle={
              <View style={{ alignItems: "center" }}>
                <BigNumber value={formatClock(c.startAt)} size={34} />
                <Text style={[text.muted, { fontSize: 12, textAlign: "center" }]}>{formatDay(c.startAt, now)}</Text>
              </View>
            }
          />
          <Text style={[text.muted, { textAlign: "center" }]}>
            {gap === 0 ? "Level on Elo" : gap > 0 ? `You're ${gap} Elo above them` : `They're ${-gap} Elo above you`}
          </Text>
        </Card>
      </Animated.View>

      <AcceptedBurst m={m} />
      <Problem title={m.failed} detail={errorText(m.command.error)} />

      {pending ? (
        <Animated.View entering={FadeInDown.delay(60).duration(380)}>
          <Card>
            <DeadlineBar
              label={m.side === "received" ? "Answer within" : "They answer within"}
              deadline={c.responseDeadline}
              from={c.createdAt}
              now={now}
              passedText="Expired"
            />
          </Card>
        </Animated.View>
      ) : null}

      <Animated.View entering={FadeInDown.delay(120).duration(380)}>
        <Card style={{ gap: 14 }}>
          <Fact icon={Clock} label="Kick-off" value={formatWhenRange(c.startAt, c.endAt, now)} />
          <Fact icon={Users} label="Format" value={FORMAT_LABEL[c.format] ?? c.format} />
          <Fact icon={MapPin} label="Area" value={radiusWords(c.radiusKm)} />
          {c.message ? <Fact icon={MessageSquareQuote} label={`From ${c.challengerTeam.name}`} value={`“${c.message}”`} /> : null}
        </Card>
      </Animated.View>

      <BookingCard m={m} now={now} />
      <Confirms m={m} confirm={confirm} setConfirm={setConfirm} />
    </StadiumPage>
  );
}

function Fact({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>["as"]; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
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

// ———————————————————————————————————————————— B: Ticket

export function ChallengeTicket({ m }: { m: ChallengeModel }) {
  const now = useTicker(1000);
  const [confirm, setConfirm] = React.useState<Confirm>(null);
  const c = m.challenge;
  const primary = primaryOf(m);
  const left = c.status === "PENDING" ? countdownText(c.responseDeadline, now) : null;

  return (
    <StadiumPage
      topBar={<PageTopBar title={challengeHeading(c, m.side)} subtitle={m.side === "received" ? "Received" : "Sent"} />}
      scroll={{ refreshControl: <RefreshControl refreshing={m.refreshing} onRefresh={m.refresh} tintColor={colors.brand} /> }}
    >
      <Animated.View entering={FadeIn.duration(300)} style={styles.ticket}>
        {/* Ticket head: the status and the competition's name. */}
        <View style={styles.ticketHead}>
          <Eyebrow style={{ color: colors.textSecondary }}>FootConnect · Algiers · Ranked</Eyebrow>
          <StatusChip kind={m.status.kind} label={m.status.label} />
        </View>

        <View style={{ padding: 18, gap: 16 }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
            <TicketField label="Date" value={formatDay(c.startAt, now)} />
            <TicketField label="Kick-off" value={formatClock(c.startAt)} big />
            <TicketField label="Format" value={FORMAT_LABEL[c.format] ?? c.format} />
            <TicketField label="Ends" value={formatClock(c.endAt)} />
            <TicketField label="Area" value={radiusWords(c.radiusKm)} wide />
          </View>
          {c.message ? (
            <Text style={[text.body, { fontStyle: "italic" }]}>“{c.message}” — {c.challengerTeam.name}</Text>
          ) : null}
          {left ? (
            <View accessible accessibilityLabel={`${m.side === "received" ? "Answer" : "They answer"} by ${formatWhen(c.responseDeadline, now)}, ${left} left`} style={styles.deadlineStrip}>
              <Icon as={Clock} aria-hidden color={colors.warning} size={18} />
              <View style={{ flex: 1 }}>
                <Text style={[text.strong, { color: colors.warning }]}>{m.side === "received" ? "Answer" : "They answer"} by {formatWhen(c.responseDeadline, now)}</Text>
              </View>
              <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.warning, fontVariant: ["tabular-nums"] }}>{left}</Text>
            </View>
          ) : null}
        </View>

        {/* The perforation. */}
        <View style={styles.perf}>
          <View style={[styles.notch, { left: -12 }]} />
          <View style={styles.dash} />
          <View style={[styles.notch, { right: -12 }]} />
        </View>

        {/* The stub: both Teams, then the commands printed on it. */}
        <View style={{ padding: 18, gap: 14 }}>
          <StubTeam t={c.challengerTeam} tag={m.side === "sent" ? "You · Challenger" : "Challenger"} onPress={() => m.go.team(c.challengerTeam.id)} />
          <StubTeam t={c.opponentTeam} tag={m.side === "received" ? "You · Opponent" : "Opponent"} onPress={() => m.go.team(c.opponentTeam.id)} />
          <AcceptedBurst m={m} />
          <Problem title={m.failed} detail={errorText(m.command.error)} />
          {primary || m.actions.length > 0 ? (
            <View style={{ gap: 8, paddingTop: 4 }}>
              {primary ? <LimeButton label={primary.label} onPress={primary.run} /> : null}
              <View style={{ flexDirection: "row", gap: 10 }}>
                {m.actions.includes("DECLINE") ? <GhostButton label="Decline" onPress={() => setConfirm("decline")} style={{ flex: 1 }} /> : null}
                {m.actions.includes("CANCEL") ? <GhostButton label="Cancel challenge" onPress={() => setConfirm("cancel")} style={{ flex: 1 }} /> : null}
              </View>
            </View>
          ) : null}
        </View>
      </Animated.View>

      {m.accepted ? (
        <Animated.View entering={FadeInDown.delay(100).duration(360)}>
          <BookingCard m={m} now={now} />
        </Animated.View>
      ) : null}
      {m.accepted && !m.bookingUnderway && !primary ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center", paddingHorizontal: 4 }}>
          <Icon as={CalendarPlus} aria-hidden color={colors.textMuted} size={16} />
          <Text style={text.muted}>{m.whoBooks}.</Text>
        </View>
      ) : null}
      <Confirms m={m} confirm={confirm} setConfirm={setConfirm} />
    </StadiumPage>
  );
}

function TicketField({ label, value, big, wide }: { label: string; value: string; big?: boolean; wide?: boolean }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={{ width: wide ? "66%" : "33%", paddingRight: 8, gap: 2 }}>
      <Eyebrow style={{ fontSize: 9.5 }}>{label}</Eyebrow>
      {big ? <BigNumber value={value} size={30} /> : <Text style={{ fontFamily: FONT.heading, fontSize: 19, color: colors.textPrimary }}>{value}</Text>}
    </View>
  );
}

function StubTeam({ t, tag, onPress }: { t: { id: string; name: string; elo: number }; tag: string; onPress: () => void }) {
  return (
    <View accessible accessibilityLabel={`${tag}: ${t.name}, ${Math.round(t.elo)} Elo`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
      <TeamMark id={t.id} name={t.name} size={40} />
      <View style={{ flex: 1 }}>
        <Eyebrow style={{ fontSize: 9.5 }}>{tag}</Eyebrow>
        <Text numberOfLines={1} onPress={onPress} style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.textPrimary, textTransform: "uppercase" }}>
          {t.name}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        <BigNumber value={String(Math.round(t.elo))} size={26} />
        <Eyebrow style={{ fontSize: 9 }}>Elo</Eyebrow>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ticket: {
    borderRadius: 22,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
  },
  ticketHead: {
    alignItems: "flex-start",
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: "rgba(255,255,255,0.04)",
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  deadlineStrip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    backgroundColor: "rgba(255,178,0,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,178,0,0.3)",
  },
  perf: { height: 24, justifyContent: "center" },
  notch: { position: "absolute", width: 24, height: 24, borderRadius: 12, backgroundColor: colors.bgBase, borderWidth: 1, borderColor: colors.borderDefault },
  dash: { marginHorizontal: 18, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: colors.borderStrong },
});
