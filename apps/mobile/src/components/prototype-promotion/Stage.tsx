/** PROTOTYPE (#253). The full-screen moment: the match, the badge, the words and the way out. */
import { DIVISIONS, divisionName, type DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { AccessibilityInfo, findNodeHandle, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, { Easing, useAnimatedReaction, useFrameCallback, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { Backdrop, Button, Eyebrow, haptics } from "@/components/stadium";
import { FONT } from "../../theme/font-names";
import { Rise } from "./pieces";
import { easeInOut, part, timeline, type Scene, type VariantKey } from "./timeline";
import { Climb, Stitch, Strike } from "./versions";

const AFTER: Record<DivisionLevel, [number, number]> = {
  1: [772, 14], 2: [806, 13], 3: [905, 14], 4: [1007, 15], 5: [1108, 14], 6: [1209, 16],
};
const MATCH = "Atlas Hydra FC 3–1 Kouba Stars";
const FR = ["Fer", "Bronze", "Argent", "Or", "Platine", "Diamant"];

/** Web only: `?v=A&to=4&t=900` opens a version stopped at that millisecond, to check a frame. */
export const query = Platform.OS === "web" ? new URLSearchParams(window.location.search) : null;
const FREEZE = query?.get("t") ?? null;

export type Smoothness = { frames: number; slow: number; worst: number };

export function words(scene: Scene, french: boolean) {
  const name = divisionName(scene.to);
  const elo = AFTER[scene.to];
  if (french) {
    const n = FR[scene.to - 1]!;
    return scene.from === null
      ? { eyebrow: "Placement terminé", title: `Ta première Division : ${n}`, elo, done: "Continuer", match: MATCH }
      : { eyebrow: "Résultat vérifié", title: `Promotion en Division ${n}`, elo, done: "Continuer", match: MATCH };
  }
  return scene.from === null
    ? { eyebrow: "Placement done", title: `You start in ${name}`, elo, done: "Continue", match: MATCH }
    : { eyebrow: "Verified result", title: `Promoted to ${name}`, elo, done: "Continue", match: MATCH };
}

/** How far the next Division is: "93 Elo to Platinum". Diamond has none above it. */
export function nextWords(scene: Scene, french = false): string {
  const next = DIVISIONS[scene.to];
  if (!next) return french ? "La plus haute Division" : "The top Division";
  const gap = next.from! - AFTER[scene.to][0];
  return french ? `${gap} Elo avant la Division ${FR[next.level - 1]}` : `${gap} Elo to ${next.name}`;
}

export function spoken(scene: Scene): string {
  const [elo, change] = AFTER[scene.to];
  const match = "Atlas Hydra FC 3, Kouba Stars 1.";
  return scene.from === null
    ? `Placement done. You start in ${divisionName(scene.to)}. Elo ${elo}. ${nextWords(scene)}. ${match}`
    : `Promoted to ${divisionName(scene.to)}, up from ${divisionName(scene.from)}. Elo ${elo}, up ${change}. ${nextWords(scene)}. ${match}`;
}

export function Stage({
  variant, scene, french, still, slow, onClose, onMeasured,
}: {
  variant: VariantKey;
  scene: Scene;
  french: boolean;
  /** Reduce Motion, or VoiceOver: the finished screen at once, with no haptic. */
  still: boolean;
  slow: boolean;
  onClose: () => void;
  onMeasured: (s: Smoothness) => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const line = React.useMemo(() => timeline(variant, scene), [variant, scene]);
  const copy = words(scene, french);
  const [after, change] = copy.elo;
  const first = scene.from === null;
  const before = after - change;
  const t = useSharedValue(still ? line.end : 0);
  const [done, setDone] = React.useState(still);
  const [elo, setElo] = React.useState(still || first ? after : before);
  const skipped = React.useRef(still);
  const heading = React.useRef<React.ComponentRef<typeof View>>(null);
  const size = Math.min(variant === "C" ? 200 : 236, width * 0.6, height * (variant === "C" ? 0.235 : 0.29));

  React.useEffect(() => {
    if (still) {
      // VoiceOver starts on the news, not on the button.
      const node = Platform.OS === "web" ? null : findNodeHandle(heading.current);
      const id = setTimeout(() => node && AccessibilityInfo.setAccessibilityFocus(node), 300);
      return () => clearTimeout(id);
    }
    if (FREEZE !== null) {
      t.value = Number(FREEZE);
      return;
    }
    const id = setTimeout(() => {
      t.value = withTiming(line.end, { duration: line.end * (slow ? 4 : 1), easing: Easing.linear });
    }, 150);
    return () => clearTimeout(id);
  }, [line, slow, still, t]);

  const landed = (i: number) => {
    if (skipped.current) return;
    if (i === line.lands.length - 1) haptics.success();
    else haptics.tick();
  };
  const { lands, button, end, words: wordsAt, land } = line;
  // A counts up to the landing, so the number causes it. B and C count beside the words.
  const [countFrom, countTo] = variant === "A" ? [150, land - 120] : [wordsAt, wordsAt + 600];
  useAnimatedReaction(
    () => t.value,
    (now, was) => {
      if (was === null) return;
      for (let i = 0; i < lands.length; i += 1) if (was < lands[i]! && now >= lands[i]!) scheduleOnRN(landed, i);
      if (was < button + 200 && now >= button + 200) scheduleOnRN(setDone, true);
      if (!first) {
        const at = (x: number) => Math.round(before + change * easeInOut(part(x, countFrom, countTo)));
        if (at(now) !== at(was)) scheduleOnRN(setElo, at(now));
      }
    },
  );

  // How smooth it was on this phone. A 60 Hz frame is 17 ms, so over 25 ms is one the eye can catch.
  const frames = useSharedValue(0);
  const slowFrames = useSharedValue(0);
  const worst = useSharedValue(0);
  const reported = useSharedValue(still);
  useFrameCallback((frame) => {
    if (reported.value || t.value <= 0) return;
    const gap = frame.timeSincePreviousFrame ?? 0;
    frames.value += 1;
    if (gap > 25) slowFrames.value += 1;
    if (gap > worst.value) worst.value = gap;
    if (t.value >= end) {
      reported.value = true;
      scheduleOnRN(onMeasured, { frames: frames.value, slow: slowFrames.value, worst: Math.round(worst.value) });
    }
  });

  const skip = () => {
    skipped.current = true;
    reported.value = true;
    t.value = end;
    setElo(after);
    setDone(true);
  };

  const Version = { A: Stitch, B: Strike, C: Climb }[variant];
  const ahead = variant === "B" ? null : nextWords(scene, french);
  const eloRow = (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 8 }}>
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textSecondary }}>Elo</Text>
      <Text style={{ fontFamily: FONT.heading, fontSize: 40, lineHeight: 46, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{elo}</Text>
      {first ? null : <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{`+${change}`}</Text>}
    </View>
  );

  return (
    <View accessibilityViewIsModal onAccessibilityEscape={onClose} style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}>
      <Backdrop />
      <View style={{ flex: 1, paddingTop: insets.top + 64, paddingBottom: Math.max(insets.bottom, 16) + 8, paddingHorizontal: 20 }}>
        <View
          ref={heading}
          accessible
          accessibilityRole="header"
          accessibilityLabel={spoken(scene)}
          style={{ flex: 1, alignItems: "center" }}
        >
          <Eyebrow>{copy.eyebrow}</Eyebrow>
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, color: colors.textSecondary, marginTop: 2 }}>{copy.match}</Text>
          {variant === "A" ? (
            // A first Elo was hidden through Placement: it appears at the landing, and never counts.
            <Rise t={t} at={first ? land : -400} style={{ marginTop: 14 }}>{eloRow}</Rise>
          ) : null}
          <View style={{ flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center" }}>
            <Version t={t} line={line} scene={scene} size={size} />
          </View>
          <Rise t={t} at={wordsAt} style={{ alignItems: "center", alignSelf: "stretch", gap: 4, marginBottom: 20 }}>
            <Text style={{ fontFamily: FONT.heading, fontSize: 44, lineHeight: 46, textTransform: "uppercase", textAlign: "center", color: colors.textPrimary }}>{copy.title}</Text>
            {variant === "A" ? null : eloRow}
            {ahead ? <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>{ahead}</Text> : null}
          </Rise>
        </View>
        <Rise t={t} at={button}><Button variant="lime" label={copy.done} onPress={onClose} /></Rise>
      </View>
      {done ? null : <Pressable aria-hidden onPress={skip} style={StyleSheet.absoluteFill} />}
    </View>
  );
}
