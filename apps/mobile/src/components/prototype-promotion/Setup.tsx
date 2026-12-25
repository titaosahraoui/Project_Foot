/**
 * PROTOTYPE (map #250, ticket #253). Pick a version and a Promotion, then play it. Opens over the
 * app, so it needs no sign-in and no API. Everything pink is the prototype's, not the design's.
 */
import { divisionName, type DivisionLevel } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Backdrop } from "@/components/stadium";
import { FONT } from "../../theme/font-names";
import { Ball } from "./pieces";
import { query, Stage, type Smoothness } from "./Stage";
import { timeline, VARIANTS, type Scene, type VariantKey } from "./timeline";

const PINK = "#ff2bd6";
const LEVELS: DivisionLevel[] = [1, 2, 3, 4, 5, 6];

function Row({ label, hint, value, onChange }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary }}>{label}</Text>
        {hint ? <Text style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.textSecondary }}>{hint}</Text> : null}
      </View>
      <Switch accessibilityLabel={label} value={value} onValueChange={onChange} trackColor={{ true: PINK }} />
    </View>
  );
}

function Prototype({ onClose }: { onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const [reader, setReader] = React.useState(false);
  const [variant, setVariant] = React.useState<VariantKey>((query?.get("v") as VariantKey | null) ?? "A");
  const [to, setTo] = React.useState<DivisionLevel>(Number(query?.get("to") ?? 4) as DivisionLevel);
  const [first, setFirst] = React.useState(Boolean(query?.get("first")));
  const [jump, setJump] = React.useState(false);
  const [still, setStill] = React.useState(false);
  const [slow, setSlow] = React.useState(false);
  const [french, setFrench] = React.useState(Boolean(query?.get("fr")));
  const [play, setPlay] = React.useState(0);
  const [open, setOpen] = React.useState(Boolean(query?.get("v")));
  const [measured, setMeasured] = React.useState<(Smoothness & { variant: VariantKey }) | null>(null);

  React.useEffect(() => {
    if (Platform.OS === "web") return; // The browser always answers "on".
    AccessibilityInfo.isScreenReaderEnabled().then(setReader).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener("screenReaderChanged", setReader);
    return () => sub.remove();
  }, []);

  const level = !first && to === 1 ? 2 : to;
  const scene = React.useMemo<Scene>(
    () => ({ to: level, from: first ? null : (Math.max(1, level - (jump ? 2 : 1)) as DivisionLevel) }),
    [level, first, jump],
  );
  const start = () => { setPlay((n) => n + 1); setOpen(true); };
  const swap = (step: number) => {
    const i = VARIANTS.findIndex((v) => v.key === variant);
    setVariant(VARIANTS[(i + step + VARIANTS.length) % VARIANTS.length]!.key);
    setPlay((n) => n + 1);
  };
  const about = VARIANTS.find((v) => v.key === variant)!;

  if (open) {
    return (
      <View style={StyleSheet.absoluteFill}>
        <Stage
          key={`${variant}-${play}`}
          variant={variant}
          scene={scene}
          french={french}
          still={still || reduce || reader}
          slow={slow}
          onClose={() => setOpen(false)}
          onMeasured={(s) => setMeasured({ ...s, variant })}
        />
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: insets.top + 6, alignItems: "center" }}>
          <View style={styles.pill}>
            <Pressable accessibilityLabel="Previous version" onPress={() => swap(-1)} style={styles.arrow}><Text style={styles.pillText}>‹</Text></Pressable>
            <Pressable accessibilityLabel="Play again" onPress={start} style={{ paddingHorizontal: 6, height: 44, justifyContent: "center" }}><Text style={styles.pillText}>{`${about.key} · ${about.name}  ↻`}</Text></Pressable>
            <Pressable accessibilityLabel="Next version" onPress={() => swap(1)} style={styles.arrow}><Text style={styles.pillText}>›</Text></Pressable>
          </View>
        </View>
      </View>
    );
  }

  const line = timeline(variant, scene);
  return (
    <View style={StyleSheet.absoluteFill}>
      <Backdrop />
      <ScrollView contentContainerStyle={{ width: "100%", maxWidth: 480, alignSelf: "center", padding: 16, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 110, gap: 10 }}>
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
          <Text style={{ fontFamily: FONT.heading, fontSize: 28, color: colors.textPrimary }}>The Promotion</Text>
          <Pressable role="button" onPress={onClose} hitSlop={10}><Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textSecondary }}>Open the app</Text></Pressable>
        </View>
        {VARIANTS.map((v) => (
          <Pressable key={v.key} role="button" aria-selected={v.key === variant} onPress={() => setVariant(v.key)} style={[styles.card, v.key === variant && { borderColor: PINK }]}>
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{`${v.key} · ${v.name}`}</Text>
            <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{v.idea}</Text>
          </Pressable>
        ))}
        <View style={{ flexDirection: "row", gap: 6, marginTop: 6 }}>
          {LEVELS.map((l) => (
            <Pressable
              key={l}
              role="button"
              accessibilityLabel={divisionName(l)}
              aria-selected={l === level}
              disabled={!first && l === 1}
              onPress={() => setTo(l)}
              style={[styles.card, { flex: 1, paddingHorizontal: 0, alignItems: "center", opacity: !first && l === 1 ? 0.3 : 1 }, l === level && { borderColor: PINK }]}
            >
              <Ball level={l} size={36} />
              <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 11, color: colors.textPrimary }}>{divisionName(l)}</Text>
            </Pressable>
          ))}
        </View>
        <Row label="First Division" hint="The end of Placement: there is no old badge." value={first} onChange={setFirst} />
        <Row label="Two Divisions at once" hint="Several verified matches since the last visit." value={jump} onChange={setJump} />
        <Row label="Reduce Motion" hint={reduce ? "On in your iPhone's settings." : reader ? "VoiceOver is on, so it is still too." : "The still version, with no haptics."} value={still || reduce || reader} onChange={setStill} />
        <Row label="Slow motion" value={slow} onChange={setSlow} />
        <Row label="French words" value={french} onChange={setFrench} />
        <Text style={{ fontFamily: FONT.sans, fontSize: 13, color: colors.textSecondary }}>
          {`Continue shows after ${(line.button / 1000).toFixed(1)} s. A tap anywhere skips to the end.`}
          {measured ? `\nLast full play, ${measured.variant}: ${measured.frames} frames, ${measured.slow} slow, longest ${measured.worst} ms.` : ""}
        </Text>
      </ScrollView>
      <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, bottom: insets.bottom + 20, alignItems: "center" }}>
        <Pressable role="button" onPress={start} style={[styles.pill, { height: 54, borderRadius: 27, paddingHorizontal: 34 }]}><Text style={[styles.pillText, { fontSize: 18 }]}>{`Play ${about.name.toLowerCase()}`}</Text></Pressable>
      </View>
    </View>
  );
}

export function PromotionPrototype() {
  const [open, setOpen] = React.useState(true);
  const insets = useSafeAreaInsets();
  if (!__DEV__) return null;
  if (open) return <Prototype onClose={() => setOpen(false)} />;
  return (
    <Pressable accessibilityLabel="Open the Promotion prototype" onPress={() => setOpen(true)} style={[styles.pill, { position: "absolute", right: 10, bottom: insets.bottom + 96, width: 44, justifyContent: "center" }]}>
      <Text style={styles.pillText}>▲</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: "row", alignItems: "center", height: 44, backgroundColor: PINK, borderRadius: 22, borderWidth: 2, borderColor: "#fff" },
  pillText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  card: { padding: 12, gap: 4, borderRadius: 16, borderWidth: 1.5, borderColor: colors.borderSubtle },
});
