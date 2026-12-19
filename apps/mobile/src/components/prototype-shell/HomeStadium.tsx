/**
 * PROTOTYPE, direction A "Stadium" (the lead from "Which tabs, and where each screen lives").
 * Glass on the bars, the game under them. A glass top bar that content scrolls under, carrying the
 * Team's mark, Elo and rank next to the bell. Then, numbers first: the standing as a scoreboard,
 * actions as a swipeable deck, the next match as a matchday card, and opponents with their marks.
 */
import { colors } from "@footconnect/ui";
import { GlassView } from "expo-glass-effect";
import { CalendarPlus, ChevronRight, Clock, MapPin, Navigation, PenLine, Shirt, ShieldCheck, Swords, Bell, type LucideIcon } from "lucide-react-native";
import * as React from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, FadeInRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBadge } from "@/components/screen";
import { Icon } from "@/components/ui/icon";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import type { HomeAction } from "../../lib/home-actions";
import { distanceWords } from "../../lib/place-words";
import { getRatingDisplay } from "../../lib/rating-display";
import { recordWords, reliabilityWords } from "../../lib/team-words";
import { formatClock, formatDay, formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { StadiumBackdrop } from "./Backdrop";
import { PressBounce, useCountUp } from "./motion";
import { BellButton, BigNumber, Delta, Eyebrow, FormStrip, GhostButton, LimeButton, Panel, resultLetter } from "./parts";
import { glassAvailable } from "./tab-bars";
import { TeamMark } from "./TeamMark";
import type { HomeData } from "./useHomeData";
import { FLOATING_BAR_GAP, FLOATING_BAR_HEIGHT } from "./variant";

export const ACTION_ICON: Record<HomeAction["target"]["screen"], LucideIcon> = {
  ChallengeDetail: Swords,
  ChoosePitch: CalendarPlus,
  MatchDetail: PenLine,
  OutcomeReview: ShieldCheck,
  Notifications: Bell,
};

const TOP_BAR = 60;

export function HomeStadium({ d }: { d: HomeData }) {
  const insets = useSafeAreaInsets();
  const team = d.activeTeam;
  const rating = getRatingDisplay(team?.competitive);
  const elo = useCountUp(rating.value);
  const latest = d.history[0];

  return (
    <View style={{ flex: 1 }}>
      <StadiumBackdrop lines />
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + TOP_BAR + 16,
          paddingBottom: insets.bottom + FLOATING_BAR_HEIGHT + FLOATING_BAR_GAP + 56,
          paddingHorizontal: 16,
          gap: 22,
        }}
        scrollIndicatorInsets={{ top: TOP_BAR, bottom: FLOATING_BAR_HEIGHT }}
        refreshControl={
          <RefreshControl
            refreshing={d.refreshing}
            onRefresh={d.refresh}
            tintColor={colors.brand}
            progressViewOffset={insets.top + TOP_BAR}
          />
        }
      >
        {d.teamsQuery.isPending ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
        ) : !team ? (
          <NoTeam d={d} />
        ) : (
          <>
            {/* Standing: the numbers first. */}
            <Animated.View entering={FadeInDown.duration(420)}>
              <PressBounce
                scaleTo={0.98}
                accessibilityRole="button"
                accessibilityLabel={`${rating.isRated ? `${rating.label} Elo` : "Unranked"}, ${d.rank ? `number ${d.rank} in Algiers` : "not ranked yet"}. Open the Leaderboard`}
                onPress={d.go.leaderboard}
                style={styles.hero}
              >
                <View style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
                  <View>
                    <Eyebrow>Team Elo</Eyebrow>
                    <BigNumber value={rating.isRated ? String(elo ?? "") : "—"} size={72} />
                    {latest ? <Delta value={latest.ratingChange} /> : <Text style={styles.muted}>No verified match yet</Text>}
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 2 }}>
                    <Eyebrow>Algiers</Eyebrow>
                    <BigNumber value={d.rank ? `#${d.rank}` : "—"} size={48} color={colors.textPrimary} />
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                      <Text style={styles.link}>Leaderboard</Text>
                      <Icon as={ChevronRight} aria-hidden color={colors.textLink} size={14} />
                    </View>
                  </View>
                </View>
                <View style={styles.heroRule} />
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
                  <View style={{ gap: 4 }}>
                    <Eyebrow>Form</Eyebrow>
                    {d.history.length > 0 ? (
                      <FormStrip results={d.history.slice(0, 5).reverse().map((h) => resultLetter(h.actualScore))} />
                    ) : (
                      <Text style={styles.muted}>—</Text>
                    )}
                  </View>
                  <View style={{ gap: 4, alignItems: "center" }}>
                    <Eyebrow>Record</Eyebrow>
                    <Text
                      accessibilityLabel={recordWords(team.competitive).label}
                      style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.textPrimary }}
                    >
                      {team.competitive.wins}-{team.competitive.draws}-{team.competitive.losses}
                    </Text>
                  </View>
                  <View style={{ gap: 4, alignItems: "flex-end" }}>
                    <Eyebrow>Reliable</Eyebrow>
                    <Text style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.textPrimary }}>
                      {d.reliability?.percentage != null ? `${d.reliability.percentage}%` : "New"}
                    </Text>
                  </View>
                </View>
              </PressBounce>
            </Animated.View>

            {/* Needs your action: a deck you swipe. The first card holds the screen's one lime button. */}
            {d.isCaptain ? (
              <Animated.View entering={FadeInDown.delay(80).duration(420)} style={{ gap: 10 }}>
                {d.actions.length > 0 ? (
                  <>
                    <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8 }}>
                      <Text accessibilityRole="header" style={styles.section}>Needs your action</Text>
                      <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.brand }}>{d.actions.length}</Text>
                    </View>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      snapToInterval={292}
                      decelerationRate="fast"
                      style={{ marginHorizontal: -16 }}
                      contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
                    >
                      {d.actions.map((a, i) => (
                        <Animated.View key={a.id} entering={FadeInRight.delay(120 + i * 70).duration(380)}>
                          <ActionCard action={a} primary={i === 0} onOpen={() => d.go.action(a)} />
                        </Animated.View>
                      ))}
                    </ScrollView>
                  </>
                ) : d.actionQuery.isSuccess ? (
                  <LimeButton label="Find an opponent" onPress={d.go.allOpponents} />
                ) : null}
              </Animated.View>
            ) : null}

            {/* Next match: a matchday card. */}
            <Animated.View entering={FadeInDown.delay(160).duration(420)} style={{ gap: 10 }}>
              <Text accessibilityRole="header" style={styles.section}>Next match</Text>
              {d.nextMatch ? (
                <View style={styles.matchCard}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Eyebrow style={{ color: colors.textSecondary }}>{formatDay(d.nextMatch.startAt, d.now)}</Eyebrow>
                    <StatusBadge kind="confirmed" />
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: 10 }}>
                    <MatchSide id={d.nextMatch.homeTeamId} name={d.nextMatch.homeTeam.name} />
                    <View style={{ alignItems: "center" }}>
                      <BigNumber value={formatClock(d.nextMatch.startAt)} size={40} />
                      <Text style={styles.muted}>{FORMAT_LABEL[d.nextMatch.format] ?? d.nextMatch.format}</Text>
                    </View>
                    <MatchSide id={d.nextMatch.awayTeamId} name={d.nextMatch.awayTeam.name} />
                  </View>
                  <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                    <Icon as={MapPin} aria-hidden color={colors.textMuted} size={14} />
                    <Text numberOfLines={1} style={[styles.muted, { flex: 1 }]}>{d.nextMatch.pitch.name}</Text>
                  </View>
                  <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                    <GhostButton label="Set lineup" icon={Shirt} onPress={() => d.go.match(d.nextMatch!)} style={{ flex: 1 }} />
                    <GhostButton label="Directions" icon={Navigation} onPress={() => d.go.directions(d.nextMatch!)} style={{ flex: 1 }} />
                  </View>
                </View>
              ) : (
                <View style={[styles.matchCard, { gap: 10 }]}>
                  <Text style={styles.body}>No match booked yet.</Text>
                  {d.isCaptain && d.actions.length > 0 ? (
                    <GhostButton label="Find an opponent" onPress={d.go.allOpponents} />
                  ) : null}
                </View>
              )}
            </Animated.View>

            {/* Opponents for the open window, with their marks. A tap opens the Team card sheet. */}
            {d.isCaptain ? (
              <Animated.View entering={FadeInDown.delay(240).duration(420)}>
                <Panel
                  title="Opponents for your window"
                  count={d.openWindow ? d.opponents.length : undefined}
                >
                  {d.openWindow ? (
                    <>
                      <View style={{ flexDirection: "row", gap: 6, alignItems: "center", paddingHorizontal: 16, paddingBottom: 6 }}>
                        <Icon as={Clock} aria-hidden color={colors.textMuted} size={14} />
                        <Text style={styles.muted}>
                          {formatWhenRange(d.openWindow.startAt, d.openWindow.endAt, d.now)} · {FORMAT_LABEL[d.openWindow.format]}
                        </Text>
                      </View>
                      {d.opponents.length === 0 ? (
                        <Text style={[styles.body, { padding: 16 }]}>
                          {d.opponentsLoading ? "Loading opponents…" : "No opponents for this window yet."}
                        </Text>
                      ) : (
                        d.opponents.map((o) => (
                          <PressBounce
                            key={o.availabilityId}
                            scaleTo={0.98}
                            accessibilityRole="button"
                            accessibilityLabel={`${o.team.name}, ${Math.round(o.team.elo)} Elo, ${distanceWords(o.distanceKm)}`}
                            onPress={() => d.go.teamCard(o)}
                            style={styles.oppRow}
                          >
                            <TeamMark id={o.team.id} name={o.team.name} size={34} />
                            <View style={{ flex: 1, gap: 2 }}>
                              <Text numberOfLines={1} style={styles.rowTitle}>{o.team.name}</Text>
                              <Text numberOfLines={1} style={styles.muted}>
                                {distanceWords(o.distanceKm)} · {reliabilityWords(o.reliability).headline}
                              </Text>
                            </View>
                            <View style={{ alignItems: "flex-end" }}>
                              <BigNumber value={String(Math.round(o.team.elo))} size={24} />
                              <Eyebrow style={{ fontSize: 9 }}>Elo</Eyebrow>
                            </View>
                          </PressBounce>
                        ))
                      )}
                      <View style={{ padding: 12 }}>
                        <GhostButton label="See all opponents" onPress={d.go.allOpponents} />
                      </View>
                    </>
                  ) : (
                    <View style={{ padding: 16, paddingTop: 0, gap: 10 }}>
                      <Text style={styles.body}>Publish a window to get opponents.</Text>
                      <GhostButton label="Publish a window" onPress={d.go.publishWindow} />
                    </View>
                  )}
                </Panel>
              </Animated.View>
            ) : null}
          </>
        )}
      </ScrollView>

      <GlassTopBar d={d} />
    </View>
  );
}

/** The glass strip on top. Content scrolls under it. */
function GlassTopBar({ d }: { d: HomeData }) {
  const insets = useSafeAreaInsets();
  const team = d.activeTeam;
  const rating = getRatingDisplay(team?.competitive);
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top + TOP_BAR }}>
      {glassAvailable() ? (
        <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor="rgba(10,15,10,0.4)" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(10,15,10,0.88)", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderDefault }]} />
      )}
      <View style={{ position: "absolute", left: 16, right: 12, bottom: 8, flexDirection: "row", alignItems: "center", gap: 10 }}>
        {team ? <TeamMark id={team.id} name={team.name} size={34} /> : null}
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" numberOfLines={1} style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, textTransform: "uppercase" }}>
            {team?.name ?? "Home"}
          </Text>
          {team ? (
            <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>
              {rating.isRated ? `${rating.label} Elo` : "Unranked"}
              {d.rank ? `  ·  No. ${d.rank} in Algiers` : ""}
              {d.isActiveCaptain ? "  ·  Captain" : ""}
            </Text>
          ) : null}
        </View>
        <BellButton unread={d.unread} onPress={d.go.notifications} glass />
      </View>
    </View>
  );
}

function ActionCard({ action, primary, onOpen }: { action: HomeAction; primary: boolean; onOpen: () => void }) {
  return (
    <View style={[styles.actionCard, primary && { borderColor: colors.borderGreen }]}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={[styles.actionIcon, primary && { backgroundColor: "rgba(195,244,0,0.14)" }]}>
          <Icon as={ACTION_ICON[action.target.screen]} aria-hidden color={primary ? colors.brand : colors.textPrimary} size={18} />
        </View>
        <Text numberOfLines={2} style={{ flex: 1, fontFamily: FONT.heading, fontSize: 22, color: colors.textPrimary, textTransform: "uppercase" }}>
          {action.verb}
        </Text>
      </View>
      <View style={{ gap: 3, flex: 1 }}>
        <Text numberOfLines={2} style={styles.body}>{action.subject}</Text>
        {action.team ? <Text style={styles.muted}>{action.team}</Text> : null}
        {action.due ? (
          <View style={{ flexDirection: "row", gap: 5, alignItems: "center" }}>
            <Icon as={Clock} aria-hidden color={colors.warning} size={13} />
            <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 12.5, color: colors.warning, flex: 1 }}>
              {action.due}
            </Text>
          </View>
        ) : null}
      </View>
      {primary ? <LimeButton label={action.verb} onPress={onOpen} /> : <GhostButton label="Open" onPress={onOpen} />}
    </View>
  );
}

function MatchSide({ id, name }: { id: string; name: string }) {
  return (
    <View style={{ width: 96, alignItems: "center", gap: 6 }}>
      <TeamMark id={id} name={name} size={44} />
      <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textPrimary, textAlign: "center" }}>
        {name}
      </Text>
    </View>
  );
}

export function NoTeam({ d }: { d: HomeData }) {
  return (
    <View style={{ gap: 14, paddingTop: 20 }}>
      <BigNumber value="NO TEAM YET" size={40} />
      <Text style={styles.body}>Create a Team to publish windows and play ranked matches, or join one from an invitation.</Text>
      <LimeButton label="Create a Team" onPress={d.go.createTeam} />
      <GhostButton label={d.invitations > 0 ? `Invitations · ${d.invitations} waiting` : "Invitations"} onPress={d.go.invitations} />
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    padding: 18,
    borderRadius: 22,
    backgroundColor: "rgba(21,25,22,0.9)",
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.6,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
    gap: 14,
  },
  heroRule: { height: 1, backgroundColor: colors.borderSubtle },
  section: { fontFamily: FONT.heading, fontSize: 22, letterSpacing: 0.4, color: colors.textPrimary, textTransform: "uppercase" },
  body: { fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textSecondary },
  muted: { fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted },
  link: { fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.textLink },
  rowTitle: { fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary },
  actionCard: {
    width: 280,
    minHeight: 220,
    padding: 16,
    gap: 12,
    borderRadius: 20,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
  },
  actionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceContainerHighest,
  },
  matchCard: {
    padding: 16,
    borderRadius: 22,
    backgroundColor: colors.surfacePanel,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 10 },
  },
  oppRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.borderSubtle,
  },
});
