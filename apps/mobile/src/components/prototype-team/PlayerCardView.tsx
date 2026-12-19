/**
 * PROTOTYPE: a player card, in the Stadium direction. Portrait, like a game's player card:
 *  - the big-number slot top left: the position until individual Elo ships, or a sample Elo
 *  - the picture or initials in the middle
 *  - the name, a C for the Captain, and matches played (verified appearances)
 * The card's band is tinted by the position's line (keeper, defence, midfield, attack), never lime,
 * and the position is always written, so colour is never the only cue.
 * One accessible element: it tells a screen reader the position and the Player.
 */
import type { PlayerCard } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Plus } from "lucide-react-native";
import { Image, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { Icon } from "@/components/ui/icon";
import { isCaptainMember } from "../../lib/team-summary";
import { FONT } from "../../theme/font-names";
import type { TacticalPosition } from "../team/FormationBoard";
import type { SlotMode } from "./variant";

export type CardSize = "xs" | "sm" | "md" | "lg";

const DIM: Record<CardSize, { w: number; big: number; avatar: number; name: number; meta: number }> = {
  xs: { w: 50, big: 15, avatar: 22, name: 9, meta: 7.5 },
  sm: { w: 62, big: 19, avatar: 28, name: 10.5, meta: 8.5 },
  md: { w: 76, big: 24, avatar: 36, name: 12, meta: 9.5 },
  lg: { w: 168, big: 52, avatar: 84, name: 22, meta: 13 },
};

/** The band colour for each line. None of them is lime: lime is the one primary action. */
const LINE_TINT: Record<TacticalPosition["roleCategory"] | "BENCH", [string, string]> = {
  GK: ["#9a7426", "#3a2c10"],
  DEF: ["#2f6a9a", "#13293b"],
  MID: ["#2f8a78", "#12332c"],
  FWD: ["#a0384a", "#3c141c"],
  BENCH: ["#4a5560", "#1c2126"],
};

const POSITION_LINE: Record<string, TacticalPosition["roleCategory"]> = { GK: "GK", DEF: "DEF", MID: "MID", FWD: "FWD" };

/** A card's width and height for a size. */
export function cardDims(size: CardSize): { w: number; h: number } {
  return { w: DIM[size].w, h: DIM[size].w * 1.38 };
}

export function hashId(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** PROTOTYPE ONLY: a made-up individual Elo, steady per Player, to show the slot filled. */
export function sampleElo(userId: string): number {
  return 950 + (hashId(userId) % 400);
}

export function playerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? parts[0]![0]! + parts[parts.length - 1]![0]! : (parts[0] ?? "?").slice(0, 2);
  return letters.toUpperCase();
}

/** The name a card prints: the surname, like a shirt. "Yacine Belkacem" → "BELKACEM". */
export function shirtName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (parts[parts.length - 1] ?? name).toUpperCase();
}

export function cardLabel(p: {
  position?: TacticalPosition;
  player?: PlayerCard;
  slot: SlotMode;
  bench?: boolean;
  editable?: boolean;
}): string {
  const where = p.bench ? "Bench" : (p.position?.label ?? "");
  if (!p.player) return `${where}, no Player yet${p.editable ? ". Choose a Player" : ""}`;
  const parts = [
    where,
    p.player.displayName,
    isCaptainMember(p.player) ? "Captain" : undefined,
    p.slot === "elo" ? `${sampleElo(p.player.userId)} Elo, sample` : undefined,
    p.player.verifiedAppearances === 1 ? "1 match played" : `${p.player.verifiedAppearances} matches played`,
  ].filter(Boolean);
  return parts.join(", ") + (p.editable ? ". Change Player" : "");
}

export function PlayerCardView({
  player,
  position,
  slot,
  size = "md",
  bench = false,
  selected = false,
  editable = false,
  style,
}: {
  player?: PlayerCard;
  position?: TacticalPosition;
  slot: SlotMode;
  size?: CardSize;
  bench?: boolean;
  selected?: boolean;
  editable?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const d = DIM[size];
  const h = d.w * 1.38;
  const line = bench
    ? player?.primaryPosition && POSITION_LINE[player.primaryPosition]
      ? POSITION_LINE[player.primaryPosition]!
      : "BENCH"
    : (position?.roleCategory ?? "BENCH");
  const [top, bottom] = LINE_TINT[line];
  const code = bench ? (player?.primaryPosition ?? "SUB") : (position?.code ?? "");
  const gid = `card-${line}-${size}`;
  const radius = size === "lg" ? 20 : 10;

  if (!player) {
    return (
      <View
        style={[
          {
            width: d.w,
            height: h,
            borderRadius: radius,
            borderWidth: 1.5,
            borderStyle: "dashed",
            borderColor: selected ? colors.textPrimary : "rgba(255,255,255,0.28)",
            backgroundColor: "rgba(10,15,10,0.55)",
            alignItems: "center",
            justifyContent: "center",
            gap: 4,
          },
          style,
        ]}
      >
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: d.big * 0.8, color: colors.textSecondary }}>
          {code}
        </Text>
        {editable ? <Icon as={Plus} aria-hidden color={colors.textSecondary} size={d.w * 0.22} /> : null}
      </View>
    );
  }

  const captain = isCaptainMember(player);
  const bigValue = slot === "elo" ? String(sampleElo(player.userId)) : code;
  const smallValue = slot === "elo" ? code : bench ? "BENCH" : (position?.label.split(" ").pop() ?? "").toUpperCase();

  return (
    <View
      style={[
        {
          width: d.w,
          height: h,
          borderRadius: radius,
          overflow: "hidden",
          borderWidth: selected ? 2 : 1,
          borderColor: selected ? colors.textPrimary : "rgba(255,255,255,0.22)",
          shadowColor: "#000",
          shadowOpacity: 0.6,
          shadowRadius: size === "lg" ? 18 : 8,
          shadowOffset: { width: 0, height: size === "lg" ? 10 : 5 },
          backgroundColor: bottom,
        },
        style,
      ]}
    >
      <Svg width="100%" height="100%" style={{ position: "absolute" }}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0.4" y2="1">
            <Stop offset="0" stopColor={top} stopOpacity="1" />
            <Stop offset="0.55" stopColor={bottom} stopOpacity="1" />
            <Stop offset="1" stopColor="#0A0F0A" stopOpacity="1" />
          </LinearGradient>
          <LinearGradient id={`${gid}-sheen`} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#ffffff" stopOpacity="0.18" />
            <Stop offset="0.35" stopColor="#ffffff" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gid})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${gid}-sheen)`} />
      </Svg>

      {/* Big-number slot, top left. */}
      <View style={{ position: "absolute", top: d.w * 0.05, left: d.w * 0.08 }}>
        <Text
          allowFontScaling={false}
          style={{ fontFamily: FONT.heading, fontSize: d.big, lineHeight: d.big * 1.02, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
        >
          {bigValue}
        </Text>
        {size !== "xs" ? (
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={{ fontFamily: FONT.sansBold, fontSize: d.meta, color: "rgba(255,255,255,0.75)", letterSpacing: 0.4, marginTop: -1 }}
          >
            {smallValue}
          </Text>
        ) : null}
      </View>

      {/* C for the Captain, top right. */}
      {captain ? (
        <View
          style={{
            position: "absolute",
            top: d.w * 0.07,
            right: d.w * 0.07,
            width: Math.max(14, d.w * 0.2),
            height: Math.max(14, d.w * 0.2),
            borderRadius: 99,
            backgroundColor: colors.textPrimary,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: Math.max(9, d.w * 0.13), color: colors.bgBase }}>
            C
          </Text>
        </View>
      ) : null}

      {/* Picture or initials. */}
      <View style={{ position: "absolute", left: 0, right: 0, top: h * 0.3, alignItems: "center" }}>
        <View
          style={{
            width: d.avatar,
            height: d.avatar,
            borderRadius: d.avatar / 2,
            backgroundColor: "rgba(0,0,0,0.35)",
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.25)",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {player.avatarUrl ? (
            <Image source={{ uri: player.avatarUrl }} style={{ width: d.avatar, height: d.avatar }} />
          ) : (
            <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: d.avatar * 0.42, color: colors.textPrimary }}>
              {playerInitials(player.displayName)}
            </Text>
          )}
        </View>
      </View>

      {/* Name and matches played. */}
      <View style={{ position: "absolute", left: 3, right: 3, bottom: d.w * 0.06, alignItems: "center" }}>
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          style={{ fontFamily: FONT.heading, fontSize: d.name, color: colors.textPrimary, letterSpacing: 0.3 }}
        >
          {size === "lg" ? player.displayName.toUpperCase() : shirtName(player.displayName)}
        </Text>
        <View style={{ height: 1, alignSelf: "stretch", marginHorizontal: d.w * 0.12, backgroundColor: "rgba(255,255,255,0.18)", marginVertical: 2 }} />
        <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: d.meta, color: "rgba(255,255,255,0.8)", fontVariant: ["tabular-nums"] }}>
          {player.verifiedAppearances} MP
        </Text>
      </View>
    </View>
  );
}
