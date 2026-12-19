/**
 * PROTOTYPE, direction B "Club hub". Home as a game's main menu: a club banner, then a grid of tiles.
 * Each tile is one number with its word. The one lime tile is the primary action: the actions due,
 * which open as a sheet, or "Find an opponent" when nothing is due. The bar is docked glass.
 */
import { colors } from "@footconnect/ui";
import { ChevronRight, MapPin, Navigation, Swords } from "lucide-react-native";
import * as React from "react";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Polyline } from "react-native-svg";
import { Icon } from "@/components/ui/icon";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { getRatingDisplay } from "../../lib/rating-display";
import { recordWords } from "../../lib/team-words";
import { formatClock, formatDay, formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { StadiumBackdrop } from "./Backdrop";
import { NoTeam } from "./HomeStadium";
import { PressBounce, useCountUp } from "./motion";
import { BellButton, BigNumber, Delta, Eyebrow, FormStrip, resultLetter } from "./parts";
import { TeamMark } from "./TeamMark";
import type { HomeData } from "./useHomeData";

export function HomeHub({ d }: { d: HomeData }) {
  const insets = useSafeAreaInsets();
  const team = d.activeTeam;
  const rating = getRatingDisplay(team?.competitive);
  const elo = useCountUp(rating.value);
  const rel = useCountUp(d.reliability?.percentage ?? null, { from: 0 });
  const latest = d.history[0];

  return (
    <View style={{ flex: 1 }}>
      <StadiumBackdrop />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: 72, paddingHorizontal: 14, gap: 10 }}
        refreshControl={<RefreshControl refreshing={d.refreshing} onRefresh={d.refresh} tintColor={colors.brand} />}
      >
        {d.teamsQuery.isPending ? (
          <ActivityIndicator color={colors.brand} style={{ marginTop: 40 }} />
        ) : !team ? (
          <NoTeam d={d} />
        ) : (
          <>
            {/* Club banner. The bell is the screen's one header action. */}
            <Animated.View entering={FadeInDown.duration(380)} style={styles.banner}>
              <Animated.View entering={ZoomIn.delay(120).springify().damping(11)}>
                <TeamMark id={team.id} name={team.name} size={58} />
              </Animated.View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text accessibilityRole="header" numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 30, lineHeight: 31, color: colors.textPrimary, textTransform: "uppercase" }}>
                  {team.name}
                </Text>
                <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12.5, color: colors.textSecondary }}>
                  {d.isActiveCaptain ? "Captain · " : ""}
                  {team.memberCount} Players · Algiers
                </Text>
              </View>
              <BellButton unread={d.unread} onPress={d.go.notifications} />
            </Animated.View>

            {/* The one lime tile. */}
            {d.isCaptain ? (
              <Animated.View entering={FadeInDown.delay(60).duration(380)}>
                {d.actions.length > 0 ? (
                  <Tile
                    lime
                    label={`${d.actions.length} ${d.actions.length === 1 ? "action" : "actions"} due. First: ${d.actions[0]!.verb}. Open the list`}
                    onPress={d.go.actionsSheet}
                    style={{ flexDirection: "row", alignItems: "center", gap: 14 }}
                  >
                    <BigNumber value={String(d.actions.length)} size={64} color={colors.textOnLime} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={{ fontFamily: FONT.heading, fontSize: 22, color: colors.textOnLime, textTransform: "uppercase" }}>
                        {d.actions.length === 1 ? "Action due" : "Actions due"}
                      </Text>
                      <Text numberOfLines={1} style={{ fontFamily: FONT.sansSemibold, fontSize: 13, color: colors.onPrimaryFixedVariant }}>
                        Next: {d.actions[0]!.verb}
                        {d.actions[0]!.due ? ` · ${d.actions[0]!.due}` : ""}
                      </Text>
                    </View>
                    <Icon as={ChevronRight} aria-hidden color={colors.textOnLime} size={24} />
                  </Tile>
                ) : d.actionQuery.isSuccess ? (
                  <Tile lime label="Find an opponent" onPress={d.go.allOpponents} style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                    <Icon as={Swords} aria-hidden color={colors.textOnLime} size={34} />
                    <Text style={{ flex: 1, fontFamily: FONT.heading, fontSize: 26, color: colors.textOnLime, textTransform: "uppercase" }}>
                      Find an opponent
                    </Text>
                    <Icon as={ChevronRight} aria-hidden color={colors.textOnLime} size={24} />
                  </Tile>
                ) : null}
              </Animated.View>
            ) : null}

            {/* Next match. */}
            <Animated.View entering={FadeInDown.delay(120).duration(380)}>
              {d.nextMatch ? (
                <>
                <Tile label={`Next match, ${d.nextMatch.homeTeam.name} v ${d.nextMatch.awayTeam.name}, ${formatDay(d.nextMatch.startAt, d.now)} at ${formatClock(d.nextMatch.startAt)}`} onPress={() => d.go.match(d.nextMatch!)}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                    <Eyebrow>Next match</Eyebrow>
                    <Eyebrow style={{ color: colors.textSecondary }}>{FORMAT_LABEL[d.nextMatch.format] ?? ""}</Eyebrow>
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 10 }}>
                    <View style={{ flexDirection: "row" }}>
                      <TeamMark id={d.nextMatch.homeTeamId} name={d.nextMatch.homeTeam.name} size={40} />
                      <View style={{ marginLeft: -10 }}>
                        <TeamMark id={d.nextMatch.awayTeamId} name={d.nextMatch.awayTeam.name} size={40} />
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textSecondary, textTransform: "uppercase" }}>
                        {formatDay(d.nextMatch.startAt, d.now)}
                      </Text>
                      <BigNumber value={formatClock(d.nextMatch.startAt)} size={46} />
                    </View>
                    {/* Room for the Directions button, which sits beside the tile's button, not inside it. */}
                    <View style={{ width: 44 }} />
                  </View>
                  <Text numberOfLines={1} style={[styles.body, { marginTop: 6 }]}>
                    v {d.nextMatch.homeTeamId === team.id ? d.nextMatch.awayTeam.name : d.nextMatch.homeTeam.name}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 5, alignItems: "center", marginTop: 2 }}>
                    <Icon as={MapPin} aria-hidden color={colors.textMuted} size={13} />
                    <Text numberOfLines={1} style={styles.muted}>{d.nextMatch.pitch.name}</Text>
                  </View>
                </Tile>
                <PressBounce
                  accessibilityRole="button"
                  accessibilityLabel="Directions"
                  onPress={() => d.go.directions(d.nextMatch!)}
                  style={[styles.roundBtn, { position: "absolute", right: 14, top: 52 }]}
                >
                  <Icon as={Navigation} aria-hidden color={colors.textPrimary} size={20} />
                </PressBounce>
                </>
              ) : (
                <Tile label="Next match: none booked yet">
                  <Eyebrow>Next match</Eyebrow>
                  <Text style={[styles.body, { marginTop: 8 }]}>No match booked yet.</Text>
                </Tile>
              )}
            </Animated.View>

            {/* Four number tiles. */}
            <Animated.View entering={FadeInDown.delay(180).duration(380)} style={styles.row}>
              <Tile half label={`${rating.isRated ? rating.label : "Unranked"} Elo. Open the Leaderboard`} onPress={d.go.leaderboard}>
                <Eyebrow>Elo</Eyebrow>
                <BigNumber value={rating.isRated ? String(elo ?? "") : "—"} size={42} />
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  {latest ? <Delta value={latest.ratingChange} size={12} /> : <View />}
                  <Sparkline points={d.history.map((h) => h.ratingAfter).reverse()} />
                </View>
              </Tile>
              <Tile half label={d.rank ? `Number ${d.rank} in Algiers. Open the Leaderboard` : "Not ranked yet"} onPress={d.go.leaderboard}>
                <Eyebrow>Algiers rank</Eyebrow>
                <BigNumber value={d.rank ? `#${d.rank}` : "—"} size={42} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: 2 }}>
                  <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textLink }}>Leaderboard</Text>
                  <Icon as={ChevronRight} aria-hidden color={colors.textLink} size={13} />
                </View>
              </Tile>
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(220).duration(380)} style={styles.row}>
              <Tile half label={d.reliability?.percentage != null ? `${d.reliability.percentage}% reliable` : "New Team, no completed match yet"}>
                <Eyebrow>Reliable</Eyebrow>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <Ring pct={rel ?? 0} />
                  <BigNumber value={d.reliability?.percentage != null ? `${rel}%` : "New"} size={34} />
                </View>
              </Tile>
              <Tile half label={recordWords(team.competitive).label}>
                <Eyebrow>Form</Eyebrow>
                {d.history.length > 0 ? (
                  <FormStrip results={d.history.slice(0, 5).reverse().map((h) => resultLetter(h.actualScore))} />
                ) : (
                  <Text style={styles.muted}>No verified match yet</Text>
                )}
                <Text style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textSecondary }}>
                  {team.competitive.wins}W {team.competitive.draws}D {team.competitive.losses}L
                </Text>
              </Tile>
            </Animated.View>

            {/* Opponents: three cards. A tap opens the Team card sheet. */}
            {d.isCaptain ? (
              <Animated.View entering={FadeInDown.delay(260).duration(380)}>
                <Tile label="Opponents for your window">
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <Eyebrow>Opponents for your window</Eyebrow>
                    {d.openWindow ? (
                      <PressBounce accessibilityRole="button" onPress={d.go.allOpponents} hitSlop={10}>
                        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12.5, color: colors.textLink }}>All</Text>
                      </PressBounce>
                    ) : null}
                  </View>
                  {d.openWindow ? (
                    <>
                      <Text style={[styles.muted, { marginTop: 4 }]}>
                        {formatWhenRange(d.openWindow.startAt, d.openWindow.endAt, d.now)}
                      </Text>
                      <View style={{ flexDirection: "row", gap: 8, marginTop: 10 }}>
                        {d.opponents.length === 0 ? (
                          <Text style={styles.body}>{d.opponentsLoading ? "Loading opponents…" : "No opponents yet."}</Text>
                        ) : (
                          d.opponents.map((o) => (
                            <PressBounce
                              key={o.availabilityId}
                              accessibilityRole="button"
                              accessibilityLabel={`${o.team.name}, ${Math.round(o.team.elo)} Elo`}
                              onPress={() => d.go.teamCard(o)}
                              style={styles.oppCard}
                            >
                              <TeamMark id={o.team.id} name={o.team.name} size={40} />
                              <Text numberOfLines={2} style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textPrimary, textAlign: "center", minHeight: 30 }}>
                                {o.team.name}
                              </Text>
                              <BigNumber value={String(Math.round(o.team.elo))} size={22} />
                            </PressBounce>
                          ))
                        )}
                      </View>
                    </>
                  ) : (
                    <PressBounce accessibilityRole="button" onPress={d.go.publishWindow} style={{ marginTop: 8 }}>
                      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textLink }}>Publish a window to get opponents</Text>
                    </PressBounce>
                  )}
                </Tile>
              </Animated.View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Tile({
  children,
  onPress,
  label,
  lime,
  half,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  label: string;
  lime?: boolean;
  half?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const base: StyleProp<ViewStyle> = [
    styles.tile,
    half && { flex: 1, minHeight: 132, justifyContent: "space-between" },
    lime && { backgroundColor: colors.brand, borderColor: colors.brandHover, shadowColor: colors.brand, shadowOpacity: 0.35 },
    style,
  ];
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={label} style={base}>
        {children}
      </View>
    );
  }
  return (
    <PressBounce haptic={lime} scaleTo={0.97} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={base}>
      {children}
    </PressBounce>
  );
}

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return null;
  const w = 64;
  const h = 22;
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const coords = points.map((p, i) => `${(i / (points.length - 1)) * w},${h - ((p - min) / span) * (h - 4) - 2}`).join(" ");
  return (
    <Svg width={w} height={h} aria-hidden>
      <Polyline points={coords} fill="none" stroke={colors.textSecondary} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
    </Svg>
  );
}

function Ring({ pct }: { pct: number }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={38} height={38} aria-hidden style={{ transform: [{ rotate: "-90deg" }] }}>
      <Circle cx={19} cy={19} r={r} stroke={colors.surfaceContainerHighest} strokeWidth={5} fill="none" />
      <Circle cx={19} cy={19} r={r} stroke={colors.win} strokeWidth={5} fill="none" strokeDasharray={`${(pct / 100) * c} ${c}`} strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8, paddingHorizontal: 2, marginBottom: 4 },
  row: { flexDirection: "row", gap: 10 },
  tile: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: "rgba(23,28,24,0.94)",
    borderWidth: 1,
    borderColor: colors.borderDefault,
    shadowColor: "#000",
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    gap: 4,
  },
  roundBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.borderStrong,
  },
  oppCard: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: 14,
    backgroundColor: colors.surfaceContainer,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  body: { fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary },
  muted: { fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textMuted },
});
