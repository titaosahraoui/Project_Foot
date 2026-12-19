/**
 * PROTOTYPE: three ways to draw the Team tab in the Stadium direction. Same data, same sheets;
 * they disagree about what leads and how the Lineup is drawn.
 *
 *  A · Pitch of cards: the standing scoreboard first, then the whole Lineup from above, every
 *      position a player card, then the bench as a row of cards.
 *  B · Lineup reveal: the Lineup leads. A tilted pitch seen from the stands, with the standing as a
 *      broadcast ribbon across its top and the cards dealt onto it one by one. The bench is a dugout.
 *  C · Squad carousel: four number tiles, a small pitch of tokens, and one big card at a time in a
 *      carousel you swipe through: the Lineup first, then the bench. A token scrolls to its card.
 */
import { colors } from "@footconnect/ui";
import { RefreshCw } from "lucide-react-native";
import * as React from "react";
import { ScrollView, Text, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeInUp, useReducedMotion } from "react-native-reanimated";
import { Icon } from "@/components/ui/icon";
import { getRatingDisplay } from "../../lib/rating-display";
import { FONT } from "../../theme/font-names";
import { PressBounce, useCountUp } from "../prototype-shell/motion";
import { BigNumber, Eyebrow, GhostButton } from "../prototype-shell/parts";
import {
  BenchRow,
  CaptainPanel,
  FormatChips,
  LineupSlot,
  LineupStatus,
  NextMatchCard,
  RosterPanel,
  Standing,
  styles,
} from "./parts";
import { cardDims, cardLabel, PlayerCardView, playerInitials, type CardSize } from "./PlayerCardView";
import { FlatPitch, TiltedPitch, tiltPoint } from "./pitches";
import type { TeamTabData } from "./useTeamTabData";
import { useTeamVariant } from "./variant";

type BodyProps = { d: TeamTabData; onPick: (code: string) => void; picking: string | null };

function sizeFor(count: number): CardSize {
  return count > 7 ? "xs" : count > 5 ? "sm" : "md";
}

function Below({ d }: { d: TeamTabData }) {
  return (
    <>
      <Animated.View entering={FadeInDown.delay(200).duration(420)}>
        <NextMatchCard d={d} />
      </Animated.View>
      <CaptainPanel d={d} />
      <RosterPanel d={d} />
    </>
  );
}

function LineupHeading({ d, light = false }: { d: TeamTabData; light?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flex: 1, minWidth: 120 }}>
        <Text accessibilityRole="header" style={styles.section}>Lineup</Text>
        <Text style={{ fontFamily: FONT.heading, fontSize: 18, color: light ? colors.textPrimary : colors.textSecondary }}>
          {d.config.formationCode}
        </Text>
      </View>
      <FormatChips d={d} />
    </View>
  );
}

/* ───────────────────────────── A · Pitch of cards ───────────────────────────── */

export function VariantPitch({ d, onPick, picking }: BodyProps) {
  const size = sizeFor(d.config.playerCount);
  const { w, h } = cardDims(size);
  return (
    <>
      <Animated.View entering={FadeInDown.duration(420)}>
        <Standing d={d} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(420)} style={{ gap: 12 }}>
        <LineupHeading d={d} />
        <FlatPitch aspect={d.config.playerCount > 7 ? 0.74 : 0.62}>
          {d.config.positions.map((pos) => (
            <LineupSlot
              key={`${d.format}-${pos.code}`}
              d={d}
              position={pos}
              size={size}
              onPick={onPick}
              selected={picking === pos.code}
              style={{
                position: "absolute",
                left: `${pos.x}%`,
                top: `${pos.y}%`,
                transform: [{ translateX: -w / 2 }, { translateY: -h / 2 }],
              }}
            />
          ))}
        </FlatPitch>
        <LineupStatus d={d} />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(140).duration(420)}>
        <BenchRow d={d} />
      </Animated.View>

      <Below d={d} />
    </>
  );
}

/* ───────────────────────────── B · Lineup reveal ───────────────────────────── */

export function VariantReveal({ d, onPick, picking }: BodyProps) {
  const { height } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [deal, setDeal] = React.useState(0);
  const pitchH = Math.min(560, Math.max(440, height * 0.56));
  const rating = getRatingDisplay(d.team!.competitive);
  const elo = useCountUp(rating.value);
  const big = d.config.playerCount <= 5;

  return (
    <>
      <View style={{ marginHorizontal: -16, gap: 0 }}>
        {/* The standing as a broadcast ribbon over the pitch. */}
        <PressBounce
          scaleTo={0.99}
          accessibilityRole="button"
          accessibilityLabel={`${rating.isRated ? `${rating.label} Elo` : "Unranked"}, ${d.rank ? `number ${d.rank} in Algiers` : "not ranked yet"}. Open the Leaderboard`}
          onPress={d.go.leaderboard}
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginHorizontal: 16,
            paddingVertical: 10,
            paddingHorizontal: 14,
            borderRadius: 16,
            backgroundColor: "rgba(10,15,10,0.8)",
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.14)",
            gap: 14,
          }}
        >
          <View>
            <Eyebrow style={{ fontSize: 9.5 }}>Team Elo</Eyebrow>
            <BigNumber value={rating.isRated ? String(elo ?? "") : "—"} size={44} />
          </View>
          <View style={{ width: 1, alignSelf: "stretch", backgroundColor: colors.borderSubtle }} />
          <Stat label="Algiers" value={d.rank ? `#${d.rank}` : "—"} />
          <Stat label="W-D-L" value={`${d.team!.competitive.wins}-${d.team!.competitive.draws}-${d.team!.competitive.losses}`} />
          <Stat label="Reliable" value={d.reliability?.percentage != null ? `${d.reliability.percentage}%` : "New"} />
        </PressBounce>

        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <Text accessibilityRole="header" style={styles.section}>Lineup</Text>
            <Text style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textSecondary }}>{d.config.formationCode}</Text>
          </View>
          {!reduce ? (
            <PressBounce
              accessibilityRole="button"
              accessibilityLabel="Play the reveal again"
              onPress={() => setDeal((n) => n + 1)}
              hitSlop={8}
              style={{ width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)" }}
            >
              <Icon as={RefreshCw} aria-hidden color={colors.textSecondary} size={15} />
            </PressBounce>
          ) : null}
        </View>
        <FormatChips d={d} style={{ paddingHorizontal: 16, paddingBottom: 10 }} />

        <TiltedPitch height={pitchH}>
          {({ w, h }) =>
            d.config.positions.map((pos, i) => {
              const q = tiltPoint(pos.x, pos.y, w, h);
              const size: CardSize = big ? (q.scale > 0.8 ? "md" : "sm") : q.scale > 0.85 ? "sm" : "xs";
              const dim = cardDims(size);
              // Deal the cards from the keeper up.
              const order = d.config.positions.length - 1 - i;
              return (
                <Animated.View
                  key={`${d.format}-${pos.code}-${deal}`}
                  entering={reduce ? undefined : FadeInUp.delay(120 + order * 110).springify().damping(13)}
                  style={{ position: "absolute", left: q.x - dim.w / 2, top: q.y - dim.h * 0.82, zIndex: Math.round(pos.y) }}
                >
                  <LineupSlot d={d} position={pos} size={size} onPick={onPick} selected={picking === pos.code} />
                  {/* A floodlit shadow under each card, so it stands on the turf. */}
                  <View
                    aria-hidden
                    style={{
                      alignSelf: "center",
                      width: dim.w * 0.8,
                      height: 6,
                      marginTop: 2,
                      borderRadius: 6,
                      backgroundColor: "rgba(0,0,0,0.45)",
                    }}
                  />
                </Animated.View>
              );
            })
          }
        </TiltedPitch>

        {/* The dugout. */}
        <View
          style={{
            marginTop: -6,
            paddingTop: 14,
            paddingBottom: 16,
            paddingHorizontal: 16,
            backgroundColor: "rgba(7,10,7,0.92)",
            borderTopWidth: 1,
            borderTopColor: "rgba(255,255,255,0.1)",
            gap: 10,
          }}
        >
          <BenchRow d={d} size="xs" title="Dugout" />
          <LineupStatus d={d} />
        </View>
      </View>

      <Below d={d} />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Eyebrow style={{ fontSize: 9.5 }}>{label}</Eyebrow>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.textPrimary }}>
        {value}
      </Text>
    </View>
  );
}

/* ───────────────────────────── C · Squad carousel ───────────────────────────── */

export function VariantCarousel({ d, onPick }: BodyProps) {
  const { slot } = useTeamVariant();
  const { width } = useWindowDimensions();
  const pageW = Math.min(width - 32, 360);
  const carousel = React.useRef<ScrollViewInstance>(null);
  const [index, setIndex] = React.useState(0);
  React.useEffect(() => {
    setIndex(0);
    carousel.current?.scrollTo({ x: 0, animated: false });
  }, [d.format, d.activeId]);

  type Page = { kind: "pos"; code: string } | { kind: "bench"; userId: string };
  const pages: Page[] = [
    ...d.config.positions.map((p) => ({ kind: "pos" as const, code: p.code })),
    ...d.bench.map((m) => ({ kind: "bench" as const, userId: m.userId })),
  ];
  const jump = (i: number) => {
    setIndex(i);
    carousel.current?.scrollTo({ x: i * (pageW + 12), animated: true });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / (pageW + 12));
    if (i !== index && i >= 0 && i < pages.length) setIndex(i);
  };
  const current = pages[index];

  return (
    <>
      <Animated.View entering={FadeInDown.duration(420)}>
        <Standing d={d} compact />
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(80).duration(420)} style={{ gap: 12 }}>
        <LineupHeading d={d} />

        {/* A small pitch of tokens. Each token jumps the carousel to its card. */}
        <FlatPitch aspect={1.5}>
          {d.config.positions.map((pos, i) => {
            const userId = d.draft.get(pos.code);
            const player = userId ? d.memberById.get(userId) : undefined;
            const on = current?.kind === "pos" && current.code === pos.code;
            const s = d.config.playerCount > 7 ? 30 : 38;
            return (
              <PressBounce
                key={pos.code}
                accessibilityRole="button"
                accessibilityLabel={`${cardLabel({ position: pos, player, slot })}. Show the card`}
                onPress={() => jump(i)}
                style={{
                  position: "absolute",
                  left: `${pos.x}%`,
                  top: `${6 + pos.y * 0.82}%`,
                  transform: [{ translateX: -s / 2 }, { translateY: -s / 2 }],
                  alignItems: "center",
                }}
              >
                <View
                  style={{
                    width: s,
                    height: s,
                    borderRadius: s / 2,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor: player ? "rgba(10,15,10,0.85)" : "transparent",
                    borderWidth: on ? 2.5 : 1.5,
                    borderStyle: player ? "solid" : "dashed",
                    borderColor: on ? colors.textPrimary : "rgba(255,255,255,0.4)",
                  }}
                >
                  <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: s * 0.36, color: colors.textPrimary }}>
                    {player ? playerInitials(player.displayName) : pos.code}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: 9, color: "rgba(255,255,255,0.8)", marginTop: 2 }}>
                  {pos.code}
                </Text>
              </PressBounce>
            );
          })}
        </FlatPitch>
      </Animated.View>

      {/* One big card at a time. */}
      <Animated.View entering={FadeIn.delay(160).duration(420)} style={{ gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Eyebrow>
            {current?.kind === "bench" ? "Bench" : (d.config.positions.find((p) => current?.kind === "pos" && p.code === current.code)?.label ?? "")}
          </Eyebrow>
          <Text style={styles.muted}>
            {index + 1} of {pages.length}
          </Text>
        </View>
        <ScrollView
          ref={carousel}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={pageW + 12}
          decelerationRate="fast"
          onScroll={onScroll}
          scrollEventThrottle={32}
          style={{ marginHorizontal: -16 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        >
          {pages.map((pg) => {
            if (pg.kind === "pos") {
              const pos = d.config.positions.find((p) => p.code === pg.code)!;
              const userId = d.draft.get(pos.code);
              const player = userId ? d.memberById.get(userId) : undefined;
              return (
                <BigCardPage key={`${d.format}-${pos.code}`} width={pageW}>
                  <View accessible accessibilityLabel={cardLabel({ position: pos, player, slot })}>
                    <PlayerCardView player={player} position={pos} slot={slot} size="lg" />
                  </View>
                  <PageFacts player={player} />
                  {d.canEdit ? (
                    <GhostButton label={player ? "Change Player" : "Choose a Player"} onPress={() => onPick(pos.code)} />
                  ) : null}
                </BigCardPage>
              );
            }
            const m = d.memberById.get(pg.userId)!;
            return (
              <BigCardPage key={`bench-${m.userId}`} width={pageW}>
                <View accessible accessibilityLabel={cardLabel({ player: m, slot, bench: true })}>
                  <PlayerCardView player={m} slot={slot} size="lg" bench />
                </View>
                <PageFacts player={m} />
              </BigCardPage>
            );
          })}
        </ScrollView>
        {/* Page dots: the Lineup's, then a gap, then the bench's. */}
        <View aria-hidden style={{ flexDirection: "row", justifyContent: "center", gap: 5, flexWrap: "wrap" }}>
          {pages.map((pg, i) => (
            <View
              key={i}
              style={{
                width: i === index ? 16 : 6,
                height: 6,
                borderRadius: 3,
                marginLeft: pg.kind === "bench" && pages[i - 1]?.kind === "pos" ? 8 : 0,
                backgroundColor: i === index ? colors.textPrimary : pg.kind === "bench" ? "rgba(255,255,255,0.15)" : "rgba(255,255,255,0.3)",
              }}
            />
          ))}
        </View>
        <LineupStatus d={d} />
      </Animated.View>

      <Below d={d} />
    </>
  );
}

function BigCardPage({ width, children }: { width: number; children: React.ReactNode }) {
  return (
    <View
      style={{
        width,
        padding: 18,
        gap: 14,
        alignItems: "center",
        borderRadius: 24,
        backgroundColor: "rgba(21,25,22,0.92)",
        borderWidth: 1,
        borderColor: colors.borderDefault,
      }}
    >
      {children}
    </View>
  );
}

function PageFacts({ player }: { player?: { primaryPosition?: string | null; verifiedAppearances: number; joinedAt: string } }) {
  if (!player) return <Text style={styles.muted}>No Player in this position yet.</Text>;
  const joined = new Date(player.joinedAt).toLocaleDateString("en-GB", { month: "short", year: "numeric" });
  return (
    <View aria-hidden style={{ flexDirection: "row", alignSelf: "stretch", justifyContent: "space-around" }}>
      <Fact label="Plays" value={player.primaryPosition ?? "—"} />
      <Fact label="Matches" value={String(player.verifiedAppearances)} />
      <Fact label="Joined" value={joined} />
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ alignItems: "center" }}>
      <Eyebrow style={{ fontSize: 9.5 }}>{label}</Eyebrow>
      <Text style={{ fontFamily: FONT.heading, fontSize: 20, color: colors.textPrimary }}>{value}</Text>
    </View>
  );
}
