import { DivisionBadge, PressBounce, SpringIn } from "@/components/stadium";
import type { PlayerRatingSummary } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Image, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { teamInitials } from "../../lib/crest";
import { CARD_RATIO, matchesPlayed, shirtName, type Line } from "../../lib/lineup";
import { playerEloWords } from "../../lib/player-elo-words";
import { FONT } from "../../theme/font-names";

/** The band's colour by line: keeper amber, defence blue, midfield teal, attack red, bench grey. Never lime. */
const BAND: Record<Line | "bench", string> = {
  keeper: stadium.lineKeeper,
  defence: stadium.lineDefence,
  midfield: stadium.lineMidfield,
  attack: stadium.lineAttack,
  bench: stadium.lineBench,
};

export interface CardPlayer {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  verifiedAppearances: number;
  /** Missing when the API is older than Player Elo: the card then shows the position code alone. */
  playerRating?: PlayerRatingSummary | undefined;
}

/**
 * A player card: portrait, with the Player Elo in the big-number slot and the position code small
 * under it, the picture or initials, the surname as on a shirt, a C for the Captain, the Division
 * and matches played, over a band coloured by line. During Placement the position code keeps the big
 * slot and "Placement 2 of 4" stands in for the Division. An empty position is a dashed outline
 * with its code, and a "+" when the Captain can fill it. It is one item for a screen reader, named
 * by `label`; it springs in when its Player changes.
 */
export function PlayerCardTile({
  width,
  code,
  line,
  player,
  isCaptain = false,
  canFill = false,
  label,
  hint,
  onPress,
  style,
}: {
  width: number;
  code: string;
  line: Line | "bench";
  player: CardPlayer | undefined;
  isCaptain?: boolean;
  canFill?: boolean;
  label: string;
  hint?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const height = width * CARD_RATIO;
  const radius = Math.round(width * 0.12);
  const elo = playerEloWords(player?.playerRating);
  const division = player?.playerRating?.division ?? null;
  const face = player ? (
    <View
      style={{
        width,
        height,
        borderRadius: radius,
        overflow: "hidden",
        backgroundColor: stadium.cardFace,
        borderWidth: 1,
        borderColor: colors.borderStrong,
        shadowColor: stadium.shadow,
        shadowOpacity: 0.5,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", paddingHorizontal: width * 0.08, paddingTop: width * 0.05 }}>
        {elo.value ? (
          <Text
            allowFontScaling={false}
            style={{ fontFamily: FONT.heading, fontSize: width * 0.24, lineHeight: width * 0.25, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
          >
            {elo.value}
          </Text>
        ) : (
          <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: width * 0.2, lineHeight: width * 0.22, color: BAND[line] }}>
            {code}
          </Text>
        )}
        {isCaptain ? (
          <View
            style={{
              width: width * 0.2,
              height: width * 0.2,
              borderRadius: width * 0.1,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: colors.textPrimary,
            }}
          >
            <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: width * 0.14, color: colors.bgBase }}>
              C
            </Text>
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <PlayerFace name={player.displayName} uri={player.avatarUrl} size={width * (elo.value ? 0.38 : 0.42)} />
        {elo.value ? (
          // Beside the face, under the Elo, so the card keeps its height.
          <Text
            allowFontScaling={false}
            style={{ position: "absolute", left: width * 0.08, top: 0, fontFamily: FONT.heading, fontSize: width * 0.14, lineHeight: width * 0.16, color: BAND[line] }}
          >
            {code}
          </Text>
        ) : null}
      </View>
      <View style={{ alignItems: "center", paddingHorizontal: width * 0.06, paddingBottom: width * 0.06 }}>
        <Text
          allowFontScaling={false}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          style={{ fontFamily: FONT.heading, fontSize: width * 0.15, letterSpacing: 0.3, color: colors.textPrimary }}
        >
          {shirtName(player.displayName)}
        </Text>
        {division !== null ? (
          <DivisionBadge level={division} size={width * 0.12} />
        ) : elo.caption ? (
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={{ fontFamily: FONT.heading, fontSize: width * 0.12, color: colors.textPrimary }}
          >
            {elo.caption}
          </Text>
        ) : null}
        <Text
          allowFontScaling={false}
          style={{ fontFamily: FONT.sansSemibold, fontSize: width * 0.1, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}
        >
          {matchesPlayed(player.verifiedAppearances)}
        </Text>
      </View>
      <View style={{ height: Math.max(4, width * 0.06), backgroundColor: BAND[line] }} />
    </View>
  ) : (
    <View
      style={{
        width,
        height,
        borderRadius: radius,
        borderWidth: 1.5,
        borderStyle: "dashed",
        borderColor: stadium.cardEmptyEdge,
        backgroundColor: stadium.fillFaint,
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
      }}
    >
      <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: width * 0.2, color: colors.textSecondary }}>
        {code}
      </Text>
      {canFill ? (
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: width * 0.26, lineHeight: width * 0.28, color: colors.textPrimary }}>
          +
        </Text>
      ) : null}
    </View>
  );

  const body = <SpringIn trigger={player?.userId ?? ""}>{face}</SpringIn>;
  if (onPress) {
    return (
      <PressBounce role="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress} style={style}>
        {body}
      </PressBounce>
    );
  }
  return (
    <View accessible accessibilityLabel={label} style={style}>
      {body}
    </View>
  );
}

/** The Player's picture, or their initials on a dark disc. Decorative: the card names the Player. */
export function PlayerFace({ name, uri, size }: { name: string; uri: string | null; size: number }) {
  const [failed, setFailed] = React.useState(false);
  return (
    <View
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: stadium.fillChip,
        borderWidth: 1,
        borderColor: colors.borderDefault,
      }}
    >
      {uri && !failed ? (
        <Image source={{ uri }} style={{ width: size, height: size }} onError={() => setFailed(true)} />
      ) : (
        <Text allowFontScaling={false} style={{ fontFamily: FONT.heading, fontSize: size * 0.42, color: colors.textPrimary }}>
          {teamInitials(name)}
        </Text>
      )}
    </View>
  );
}
