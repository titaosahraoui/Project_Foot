import { Backdrop, Button, Eyebrow, haptics, useClock } from "@/components/stadium";
import type { PlayerPromotion } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { AccessibilityInfo, Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useAnimatedReaction, useReducedMotion } from "react-native-reanimated";
import { initialWindowMetrics, SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { COUNT_FROM_MS, easeInOut, elapsedPart, promotionTimeline } from "../../lib/promotion-timeline";
import { promotionWords, type PromotionWords } from "../../lib/promotion-words";
import { FONT } from "../../theme/font-names";
import { Rise, type Clock } from "./effects";
import { Stitch } from "./Stitch";

/**
 * Whether to show the finished screen at once: with Reduce Motion or a screen reader on. Null until
 * the phone has said. The web preview can't tell, and says there is no screen reader.
 */
function useStillVersion(): boolean | null {
  const reduceMotion = useReducedMotion();
  const [screenReader, setScreenReader] = React.useState<boolean | null>(Platform.OS === "web" ? false : null);
  React.useEffect(() => {
    if (Platform.OS === "web") return;
    let mounted = true;
    AccessibilityInfo.isScreenReaderEnabled()
      .catch(() => false)
      .then((on) => {
        if (mounted) setScreenReader(on);
      });
    return () => {
      mounted = false;
    };
  }, []);
  return reduceMotion || screenReader;
}

/** The Elo counting past the line to its new number, with the clock. */
function CountedElo({ clock, from, to, until }: { clock: Clock; from: number | null; to: number; until: number }) {
  const start = from ?? to;
  const [elo, setElo] = React.useState(() => (clock.value >= until ? to : start));
  useAnimatedReaction(
    () => Math.round(start + (to - start) * easeInOut(elapsedPart(clock.value, COUNT_FROM_MS, until))),
    (now, before) => {
      if (now !== before) scheduleOnRN(setElo, now);
    },
  );
  return (
    <Text
      allowFontScaling={false}
      style={{ fontFamily: FONT.heading, fontSize: 40, lineHeight: 46, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}
    >
      {elo}
    </Text>
  );
}

/** What `PromotionStage` takes. `onFinished` runs once, when the finished screen appears: played through or skipped. */
interface PromotionStageProps {
  promotion: PlayerPromotion;
  onFinished?: () => void;
  onClose: () => void;
}

function Stage({
  promotion,
  still,
  onFinished,
  onClose,
  backRef,
}: PromotionStageProps & {
  still: boolean;
  /** What the phone's own way back does now. */
  backRef: React.RefObject<() => void>;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { divisionFrom: from, divisionTo: to } = promotion;
  const words: PromotionWords = promotionWords(promotion);
  const { lands, landed, counted, words: wordsAt, continueAt, end } = React.useMemo(
    () => promotionTimeline({ from, to }),
    [from, to],
  );
  const { clock, finish } = useClock(end, still);
  const [canContinue, setCanContinue] = React.useState(still);
  const skipped = React.useRef(still);

  const land = (index: number) => {
    if (skipped.current) return;
    if (index === lands.length - 1) haptics.success();
    else haptics.tick();
  };
  useAnimatedReaction(
    () => clock.value,
    (now, before) => {
      if (before === null) return;
      for (let i = 0; i < lands.length; i += 1) {
        if (before < lands[i]! && now >= lands[i]!) scheduleOnRN(land, i);
      }
      if (before < continueAt && now >= continueAt) scheduleOnRN(setCanContinue, true);
    },
  );
  const skip = () => {
    skipped.current = true;
    finish();
    setCanContinue(true);
  };
  // Going back early skips, like a tap, so the finished screen always appears.
  const back = canContinue ? onClose : skip;

  const finished = React.useRef(onFinished);
  React.useEffect(() => {
    backRef.current = back;
    finished.current = onFinished;
  });
  React.useEffect(() => {
    if (canContinue) finished.current?.();
  }, [canContinue]);

  const elo = (
    <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 8 }}>
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textSecondary }}>Elo</Text>
      <CountedElo clock={clock} from={words.elo.from} to={words.elo.to} until={counted} />
      {words.elo.change ? (
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {words.elo.change}
        </Text>
      ) : null}
    </View>
  );

  return (
    <View accessibilityViewIsModal onAccessibilityEscape={back} style={{ flex: 1, overflow: "hidden" }}>
      <Backdrop />
      <View style={{ flex: 1, paddingTop: insets.top + 48, paddingBottom: Math.max(insets.bottom, 16) + 8, paddingHorizontal: 20 }}>
        <View accessible accessibilityRole="header" accessibilityLabel={words.spoken} style={{ flex: 1, alignItems: "center" }}>
          <Eyebrow>{words.eyebrow}</Eyebrow>
          <Text style={{ marginTop: 2, textAlign: "center", fontFamily: FONT.sansMedium, fontSize: 15, color: colors.textSecondary }}>
            {words.match}
          </Text>
          {/* An Elo that doesn't count appears at the landing. */}
          {words.elo.from === null ? (
            <Rise clock={clock} at={landed} style={{ marginTop: 14 }}>
              {elo}
            </Rise>
          ) : (
            <View style={{ marginTop: 14 }}>{elo}</View>
          )}
          <View style={{ flex: 1, alignSelf: "stretch", alignItems: "center", justifyContent: "center" }}>
            <Stitch clock={clock} from={from} to={to} size={Math.min(236, width * 0.6, height * 0.29)} />
          </View>
          <Rise clock={clock} at={wordsAt} style={{ alignSelf: "stretch", alignItems: "center", gap: 4, marginBottom: 20 }}>
            <Text style={{ textAlign: "center", fontFamily: FONT.heading, fontSize: 44, lineHeight: 48, textTransform: "uppercase", color: colors.textPrimary }}>
              {words.title}
            </Text>
            <Text style={{ textAlign: "center", fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
              {words.next}
            </Text>
          </Rise>
        </View>
        <Rise clock={clock} at={continueAt}>
          <Button variant="lime" label="Continue" onPress={onClose} />
        </Rise>
      </View>
      {canContinue ? null : <Pressable aria-hidden onPress={skip} style={StyleSheet.absoluteFill} />}
    </View>
  );
}

/**
 * The moment a Player reaches a higher Division, or their first: full screen over everything, tab
 * bar included. It plays once, a tap skips to the finished screen, and it never closes by
 * itself: Continue does, or the phone's own way back once it has finished.
 * With Reduce Motion or a screen reader it is the finished screen at once, with no haptics.
 * Mount it to play it.
 */
export function PromotionStage(props: PromotionStageProps) {
  const still = useStillVersion();
  const backRef = React.useRef(props.onClose);
  if (still === null) return null;
  return (
    <Modal transparent statusBarTranslucent navigationBarTranslucent animationType={still ? "none" : "fade"} onRequestClose={() => backRef.current()}>
      <SafeAreaProvider initialMetrics={initialWindowMetrics}>
        <Stage {...props} still={still} backRef={backRef} />
      </SafeAreaProvider>
    </Modal>
  );
}
