import type { FormatCode, PlayerCard } from "@footconnect/shared";
import { stadium } from "@footconnect/ui";
import * as React from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Line as SvgLine, RadialGradient, Rect, Stop } from "react-native-svg";
import { cardLabel, FORMATIONS, pitchLayout, type LineupDraft } from "../../lib/lineup";
import { isCaptainMember } from "../../lib/team-summary";
import { PlayerCardTile } from "./PlayerCardTile";

const STRIPES = 8;

/** The pitch from above at night: mown stripes, chalk lines, and a floodlit glow over the centre. Decorative. */
function NightPitch({ width, height }: { width: number; height: number }) {
  const gid = `pitch-glow-${React.useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const line = stadium.pitchLine;
  const m = width * 0.04;
  const boxW = width * 0.56;
  const boxH = height * 0.15;
  return (
    <Svg style={StyleSheet.absoluteFill} width={width} height={height} aria-hidden>
      <Defs>
        <RadialGradient id={gid} cx="50%" cy="45%" r="60%">
          <Stop offset="0" stopColor={stadium.pitchGlow} stopOpacity={0.16} />
          <Stop offset="1" stopColor={stadium.pitchGlow} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill={stadium.pitchTurf} />
      {Array.from({ length: STRIPES }, (_, i) =>
        i % 2 === 1 ? (
          <Rect key={i} x={0} y={(height / STRIPES) * i} width={width} height={height / STRIPES} fill={stadium.pitchStripe} />
        ) : null,
      )}
      <Rect x={0} y={0} width={width} height={height} fill={`url(#${gid})`} />
      <Rect x={m} y={m} width={width - 2 * m} height={height - 2 * m} fill="none" stroke={line} strokeWidth={1.5} rx={4} />
      <SvgLine x1={m} y1={height / 2} x2={width - m} y2={height / 2} stroke={line} strokeWidth={1.5} />
      <Circle cx={width / 2} cy={height / 2} r={width * 0.14} fill="none" stroke={line} strokeWidth={1.5} />
      <Circle cx={width / 2} cy={height / 2} r={2.5} fill={line} />
      <Rect x={(width - boxW) / 2} y={m} width={boxW} height={boxH} fill="none" stroke={line} strokeWidth={1.5} />
      <Rect x={(width - boxW) / 2} y={height - m - boxH} width={boxW} height={boxH} fill="none" stroke={line} strokeWidth={1.5} />
    </Svg>
  );
}

/**
 * The Lineup: a pitch from above at night, taller than it is wide, with a player card on every
 * position. The Captain taps a card to choose its Player; everyone else reads it.
 */
export function LineupPitch({
  format,
  draft,
  members,
  editable,
  onChoose,
}: {
  format: FormatCode;
  draft: LineupDraft;
  members: readonly PlayerCard[];
  editable: boolean;
  onChoose?: (positionCode: string) => void;
}) {
  const [width, setWidth] = React.useState(0);
  const formation = FORMATIONS[format];
  const byId = new Map(members.map((m) => [m.userId, m]));
  const layout = width > 0 ? pitchLayout(format, width) : null;

  return (
    <View
      onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))}
      style={{ width: "100%", aspectRatio: formation.aspect, borderRadius: 18, overflow: "hidden", backgroundColor: stadium.pitchTurf }}
    >
      {layout ? (
        <>
          <NightPitch width={layout.width} height={layout.height} />
          {layout.cards.map((card) => {
            const userId = draft.get(card.code);
            const player = userId ? byId.get(userId) : undefined;
            const isCaptain = player ? isCaptainMember(player) : false;
            return (
              <PlayerCardTile
                // Keyed by Format too: switching Format draws new cards, and only a pick springs one in.
                key={`${format}-${card.code}`}
                width={layout.cardWidth}
                code={card.code}
                line={card.line}
                player={player}
                isCaptain={isCaptain}
                canFill={editable}
                label={cardLabel({ positionLabel: card.label, player, isCaptain })}
                hint={editable ? "Choose a Player for this position" : undefined}
                onPress={editable && onChoose ? () => onChoose(card.code) : undefined}
                style={{ position: "absolute", left: card.left, top: card.top }}
              />
            );
          })}
        </>
      ) : null}
    </View>
  );
}
