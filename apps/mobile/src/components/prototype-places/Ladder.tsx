/** PROTOTYPE (#259). The whole ladder: A is a sheet with six rows, C is a page to climb. */
import { DIVISION_CUSHION, DIVISIONS, type DivisionLevel } from "@footconnect/shared";
import { colors, stadium } from "@footconnect/ui";
import * as React from "react";
import { Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Backdrop } from "@/components/stadium";
import { FONT } from "../../theme/font-names";
import { EmptyLines, FullBadge, gapTo, Halo, LEVELS, NextLine, Title, Words } from "./parts";
import { nameOf, rangeOf, usePlaces, type Standing } from "./places";

const DOWN = [...LEVELS].reverse();

function rule(s: Standing, french: boolean): string {
  const from = s.level ? DIVISIONS[s.level - 1]!.from : null;
  if (s.level && from) {
    const floor = from - DIVISION_CUSHION;
    const name = nameOf(s.level, french);
    if (s.who === "team") return french ? `L'équipe garde ${name} jusqu'à ${floor} Elo.` : `The Team keeps ${name} down to ${floor} Elo.`;
    return french ? `Tu gardes ${name} jusqu'à ${floor} Elo.` : `You keep ${name} down to ${floor} Elo.`;
  }
  return french ? "Seuls les matchs vérifiés comptent." : "Only verified matches count.";
}

function Tag({ standing }: { standing: Standing }) {
  const { french } = usePlaces();
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.textPrimary }}>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: 11, letterSpacing: 0.8, color: colors.bgBase }}>
        {`${standing.who === "team" ? (french ? "ÉQUIPE" : "YOUR TEAM") : french ? "TOI" : "YOU"} · ${standing.elo}`}
      </Text>
    </View>
  );
}

function Rung({ level, standing }: { level: DivisionLevel; standing: Standing }) {
  const { french } = usePlaces();
  const mine = level === standing.level;
  const gap = gapTo(level, standing);
  return (
    <View
      accessible
      accessibilityLabel={`${nameOf(level, french)}, ${rangeOf(level, french)}${mine ? `, yours, ${standing.elo}` : gap ? `, ${gap} Elo away` : ""}`}
      style={[
        { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 12, paddingVertical: mine ? 12 : 7, borderRadius: 18, borderWidth: 1, borderColor: "transparent" },
        mine && { backgroundColor: stadium.fillChip, borderColor: colors.borderStrong },
      ]}
    >
      <View style={{ width: 84, alignItems: "center" }}><FullBadge level={level} size={mine ? 84 : 52} /></View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Title size={mine ? 28 : 21}>{nameOf(level, french)}</Title>
          {mine ? <Tag standing={standing} /> : null}
        </View>
        {mine ? <NextLine standing={standing} /> : <Words>{rangeOf(level, french)}</Words>}
      </View>
      {gap ? <Words bold color={colors.textPrimary}>{`+${gap}`}</Words> : null}
    </View>
  );
}

function Close({ onPress }: { onPress: () => void }) {
  const { french } = usePlaces();
  return (
    <Pressable role="button" onPress={onPress} hitSlop={8} style={{ minHeight: 44, justifyContent: "center" }}>
      <Words bold size={16} color={colors.textPrimary}>{french ? "Fermer" : "Done"}</Words>
    </Pressable>
  );
}

function Sheet({ standing, onClose }: { standing: Standing; onClose: () => void }) {
  const { french } = usePlaces();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bgBase }} contentContainerStyle={{ width: "100%", maxWidth: 480, alignSelf: "center", padding: 16, paddingBottom: insets.bottom + 24, gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 }}>
        <Title size={28}>{french ? "Les Divisions" : "Divisions"}</Title>
        <Close onPress={onClose} />
      </View>
      {standing.level === null ? <View style={{ padding: 14, marginBottom: 6, borderRadius: 18, backgroundColor: stadium.fillChip }}><EmptyLines standing={standing} /></View> : null}
      {DOWN.map((l) => <Rung key={l} level={l} standing={standing} />)}
      <View style={{ paddingTop: 10 }}><Words center>{rule(standing, french)}</Words></View>
    </ScrollView>
  );
}

const STEP = 178;

/** The page opens on your badge and scrolls up to Diamond. */
function ClimbPage({ standing, onClose }: { standing: Standing; onClose: () => void }) {
  const { french } = usePlaces();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const ref = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const at = standing.level === null ? 6 : 6 - standing.level;
  const top = insets.top + 70;
  const goToMine = () => ref.current?.scrollTo({ y: Math.max(0, top + at * STEP + STEP / 2 - height * 0.5), animated: false });
  return (
    <View style={{ flex: 1, backgroundColor: colors.bgBase }}>
      <Backdrop />
      <ScrollView ref={ref} onContentSizeChange={goToMine} contentContainerStyle={{ width: "100%", maxWidth: 480, alignSelf: "center", paddingTop: top, paddingBottom: insets.bottom + 40, paddingHorizontal: 20 }}>
        <View style={{ position: "absolute", left: 20 + 65 - 1, top: top + STEP / 2, height: STEP * 5, borderLeftWidth: 2, borderStyle: "dashed", borderColor: colors.borderStrong }} />
        {DOWN.map((l) => {
          const mine = l === standing.level;
          const gap = gapTo(l, standing);
          return (
            <View key={l} accessible accessibilityLabel={`${nameOf(l, french)}, ${rangeOf(l, french)}${mine ? ", yours" : ""}`} style={{ height: STEP, flexDirection: "row", alignItems: "center", gap: 18 }}>
              <View style={{ width: 130, alignItems: "center" }}>
                {mine ? <Halo level={l} size={270} /> : null}
                <FullBadge level={l} size={mine ? 130 : 84} />
              </View>
              <View style={{ flex: 1, gap: 6, alignItems: "flex-start" }}>
                <Title size={mine ? 36 : 26}>{nameOf(l, french)}</Title>
                {mine ? <Tag standing={standing} /> : null}
                {mine ? <NextLine standing={standing} /> : <Words>{rangeOf(l, french)}</Words>}
                {mine ? <Words size={13}>{rule(standing, french)}</Words> : null}
                {gap ? <Words bold color={colors.textPrimary}>{french ? `Encore ${gap} Elo` : `${gap} Elo away`}</Words> : null}
              </View>
            </View>
          );
        })}
        {standing.level === null ? (
          <View style={{ paddingTop: 10, flexDirection: "row", alignItems: "center", gap: 18 }}>
            <View style={{ width: 130, alignItems: "center" }}><FullBadge level={null} size={110} /></View>
            <View style={{ flex: 1 }}><EmptyLines standing={standing} /></View>
          </View>
        ) : null}
      </ScrollView>
      <View style={{ position: "absolute", left: 0, right: 0, top: 0, paddingTop: insets.top, paddingHorizontal: 20, flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: stadium.barSurface }}>
        <Title size={26}>{french ? "Les Divisions" : "Divisions"}</Title>
        <Close onPress={onClose} />
      </View>
    </View>
  );
}

export function LadderHost() {
  const { ladder, openLadder, place } = usePlaces();
  const close = () => openLadder(null);
  if (!ladder) return null;
  const page = place === "C";
  return (
    <Modal visible animationType={Platform.OS === "web" ? "none" : "slide"} presentationStyle={page ? "fullScreen" : "pageSheet"} onRequestClose={close} onDismiss={close} allowSwipeDismissal={!page}>
      {page ? <ClimbPage standing={ladder} onClose={close} /> : <Sheet standing={ladder} onClose={close} />}
    </Modal>
  );
}
