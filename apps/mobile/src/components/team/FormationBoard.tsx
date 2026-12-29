import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { replyWord, type AnswersByPlayer } from "../../lib/match-replies";
import type { FormatCode, PlayerCard } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";

export interface TacticalPosition {
  code: string;
  label: string;
  roleCategory: "GK" | "DEF" | "MID" | "FWD";
  x: number; // percentage 0 - 100
  y: number; // percentage 0 - 100
}

export const FORMATION_CONFIGS: Record<
  FormatCode,
  {
    formationCode: string;
    playerCount: number;
    positions: TacticalPosition[];
  }
> = {
  FIVE_A_SIDE: {
    formationCode: "1-2-1",
    playerCount: 5,
    positions: [
      { code: "GK", label: "Goalkeeper", roleCategory: "GK", x: 50, y: 86 },
      { code: "LB", label: "Left back", roleCategory: "DEF", x: 26, y: 62 },
      { code: "RB", label: "Right back", roleCategory: "DEF", x: 74, y: 62 },
      { code: "CM", label: "Centre midfield", roleCategory: "MID", x: 50, y: 38 },
      { code: "ST", label: "Striker", roleCategory: "FWD", x: 50, y: 14 },
    ],
  },
  SEVEN_A_SIDE: {
    formationCode: "2-3-1",
    playerCount: 7,
    positions: [
      { code: "GK", label: "Goalkeeper", roleCategory: "GK", x: 50, y: 88 },
      { code: "LCB", label: "Left centre back", roleCategory: "DEF", x: 30, y: 68 },
      { code: "RCB", label: "Right centre back", roleCategory: "DEF", x: 70, y: 68 },
      { code: "LM", label: "Left midfield", roleCategory: "MID", x: 18, y: 44 },
      { code: "CM", label: "Centre midfield", roleCategory: "MID", x: 50, y: 44 },
      { code: "RM", label: "Right midfield", roleCategory: "MID", x: 82, y: 44 },
      { code: "ST", label: "Striker", roleCategory: "FWD", x: 50, y: 16 },
    ],
  },
  ELEVEN_A_SIDE: {
    formationCode: "4-4-2",
    playerCount: 11,
    positions: [
      { code: "GK", label: "Goalkeeper", roleCategory: "GK", x: 50, y: 88 },
      { code: "LB", label: "Left back", roleCategory: "DEF", x: 14, y: 70 },
      { code: "LCB", label: "Left centre back", roleCategory: "DEF", x: 38, y: 70 },
      { code: "RCB", label: "Right centre back", roleCategory: "DEF", x: 62, y: 70 },
      { code: "RB", label: "Right back", roleCategory: "DEF", x: 86, y: 70 },
      { code: "LM", label: "Left midfield", roleCategory: "MID", x: 14, y: 44 },
      { code: "LCM", label: "Left centre midfield", roleCategory: "MID", x: 38, y: 44 },
      { code: "RCM", label: "Right centre midfield", roleCategory: "MID", x: 62, y: 44 },
      { code: "RM", label: "Right midfield", roleCategory: "MID", x: 86, y: 44 },
      { code: "LST", label: "Left striker", roleCategory: "FWD", x: 36, y: 18 },
      { code: "RST", label: "Right striker", roleCategory: "FWD", x: 64, y: 18 },
    ],
  },
};

export interface FormationSlotAssignment {
  positionCode: string;
  userId: string;
  sortOrder: number;
}

export interface FormationBoardProps {
  format: FormatCode;
  slots?: FormationSlotAssignment[];
  members?: PlayerCard[];
  /** With Replies, each chosen Player shows theirs under their name. */
  answers?: AnswersByPlayer;
  selectedPositionCode?: string | null;
  onSlotPress?: (positionCode: string, currentUserId?: string) => void;
  interactive?: boolean;
}

/** The pitch's lines, flat and quiet: the positions carry the meaning. */
function PitchLines() {
  const stroke = colors.borderSubtle;
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 300 420" preserveAspectRatio="none" aria-hidden>
      <Rect x="12" y="12" width="276" height="396" fill="none" stroke={stroke} strokeWidth={1.5} rx="8" />
      <Line x1="12" y1="210" x2="288" y2="210" stroke={stroke} strokeWidth={1.5} />
      <Circle cx="150" cy="210" r="44" fill="none" stroke={stroke} strokeWidth={1.5} />
      <Rect x="72" y="12" width="156" height="64" fill="none" stroke={stroke} strokeWidth={1.5} />
      <Rect x="72" y="344" width="156" height="64" fill="none" stroke={stroke} strokeWidth={1.5} />
    </Svg>
  );
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/**
 * A formation on a pitch. Each position shows its code, or the chosen Player's first name.
 * When interactive, each position is one button that names the position and its Player.
 */
export function FormationBoard({
  format,
  slots = [],
  members = [],
  answers = null,
  selectedPositionCode = null,
  onSlotPress,
  interactive = false,
}: FormationBoardProps) {
  const config = FORMATION_CONFIGS[format];
  const { fontScale } = useWindowDimensions();
  // Android scales a line's height past its font's cap, up to 2 times.
  const replyLine = answers ? 20 * Math.min(fontScale, 2) : 0;
  const memberMap = new Map(members.map((m) => [m.userId, m]));
  const slotMap = new Map(slots.map((s) => [s.positionCode, s]));
  const size = format === "ELEVEN_A_SIDE" ? 40 : 44;

  return (
    <View className="bg-surface-sunken border-border relative aspect-[0.76] w-full max-h-[520px] overflow-hidden rounded-xl border">
      <PitchLines />
      {/* Lifted by the Reply line, so the goalkeeper's isn't cut off at the bottom. */}
      <View className="absolute inset-x-0 top-0" style={{ bottom: replyLine }}>
        {config.positions.map((pos) => {
          const slot = slotMap.get(pos.code);
          const player = slot ? memberMap.get(slot.userId) : undefined;
          const selected = selectedPositionCode === pos.code;
          const answer = player && answers ? (answers.get(player.userId) ?? null) : undefined;
          const reply = answer === undefined ? null : replyWord(answer);
          const label = [pos.label, player ? player.displayName : "no Player yet", reply].filter(Boolean).join(", ");
          const node = (
            <>
              <View
                style={{ width: size, height: size, borderRadius: size / 2 }}
                className={cn(
                  "items-center justify-center",
                  player ? "bg-card border-border-strong border" : "border-border-strong border border-dashed",
                  selected && "border-primary border-2",
                )}
              >
                <Text className="font-sans-semibold text-foreground text-xs">{pos.code}</Text>
              </View>
              <Text
                numberOfLines={1}
                maxFontSizeMultiplier={1.6}
                className={cn("mt-1 max-w-[76px] text-center text-xs", player ? "text-foreground" : "text-muted-foreground")}
              >
                {player ? firstName(player.displayName) : " "}
              </Text>
              {reply ? (
                <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="text-xs" style={{ color: answer === "OUT" ? colors.draw : colors.textSecondary }}>
                  {reply}
                </Text>
              ) : null}
            </>
          );
          const place = {
            position: "absolute" as const,
            left: `${pos.x}%` as const,
            top: `${pos.y}%` as const,
            width: 80,
            transform: [{ translateX: -40 }, { translateY: -size / 2 - 4 }],
          };
          return interactive && onSlotPress ? (
            <Pressable
              key={pos.code}
              style={place}
              className="min-h-11 items-center active:opacity-70"
              onPress={() => onSlotPress(pos.code, slot?.userId)}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
            >
              {node}
            </Pressable>
          ) : (
            <View key={pos.code} style={place} className="items-center" accessible accessibilityLabel={label}>
              {node}
            </View>
          );
        })}
      </View>
    </View>
  );
}
