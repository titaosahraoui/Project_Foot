/**
 * PROTOTYPE: a Team mark until Teams have colours or logos (the API sends neither).
 * Initials on a crest. The crest's colour comes from the Team's id, from a set that never uses lime,
 * because lime is kept for the one primary action. Hidden from screen readers: the name is read beside it.
 */
import { colors } from "@footconnect/ui";
import { Text, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { FONT } from "../../theme/font-names";

const CRESTS = [
  ["#2b5f8a", "#173550"],
  ["#8a2b3c", "#4d1622"],
  ["#5e3f8f", "#33214f"],
  ["#2b7a6a", "#16443b"],
  ["#946022", "#4f3311"],
  ["#3f4f63", "#222c38"],
  ["#7a2b74", "#431640"],
  ["#2c6b38", "#173c1f"],
] as const;

function hash(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** PROTOTYPE (#207): a Team's crest colours, for its own row on the Leaderboard. */
export function crestColors(id: string): readonly [string, string] {
  return CRESTS[hash(id) % CRESTS.length]!;
}

export function teamInitials(name: string): string {
  const words = name
    .replace(/\b(FC|SC|CF|AC|United|Sporting)\b/gi, (w) => (name.trim().split(/\s+/).length <= 2 ? w : ""))
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const letters = words.length >= 2 ? words[0]![0]! + words[1]![0]! : (words[0] ?? name).slice(0, 2);
  return letters.toUpperCase();
}

export function TeamMark({ id, name, size = 40 }: { id: string; name: string; size?: number }) {
  const [top, bottom] = CRESTS[hash(id) % CRESTS.length]!;
  const gid = `crest-${hash(id)}`;
  return (
    <View aria-hidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size * 1.12 }}>
      <Svg width={size} height={size * 1.12} viewBox="0 0 40 45">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} />
            <Stop offset="1" stopColor={bottom} />
          </LinearGradient>
        </Defs>
        <Path
          d="M20 1.5 L37 7 V21 C37 32 29.5 39.5 20 43.5 C10.5 39.5 3 32 3 21 V7 Z"
          fill={`url(#${gid})`}
          stroke="rgba(255,255,255,0.22)"
          strokeWidth={1.2}
        />
      </Svg>
      <View style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", paddingBottom: size * 0.08 }}>
        <Text
          allowFontScaling={false}
          style={{ fontFamily: FONT.heading, fontSize: size * 0.42, color: colors.textPrimary, letterSpacing: 0.5 }}
        >
          {teamInitials(name)}
        </Text>
      </View>
    </View>
  );
}
