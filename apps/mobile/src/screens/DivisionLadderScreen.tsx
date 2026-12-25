import { Button, DivisionProgress, DivisionWord, EmptyStanding, FullBadge } from "@/components/stadium";
import { colors, stadium } from "@footconnect/ui";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  cushionWords,
  ladderRungs,
  rungLabel,
  standingLabel,
  type DivisionStanding,
  type LadderRung,
} from "../lib/division-standing";
import type { SharedPagesParamList } from "../navigation";
import { FONT } from "../theme/font-names";

type Props = NativeStackScreenProps<SharedPagesParamList, "DivisionLadder">;

/** Your row's badge, and the width every badge is centred in. */
const YOURS = 84;

/** "YOU · 1043", white like the Leaderboard's YOU tag, never lime. */
function Tag({ children }: { children: string }) {
  return (
    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.textPrimary }}>
      <Text allowFontScaling={false} style={{ fontFamily: FONT.sansBold, fontSize: 11, letterSpacing: 0.8, color: colors.bgBase }}>
        {children}
      </Text>
    </View>
  );
}

function Rung({ rung, standing }: { rung: LadderRung; standing: DivisionStanding }) {
  const { level, range, yours, gap } = rung;
  return (
    <View
      accessible
      accessibilityLabel={rungLabel(rung, standing)}
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        paddingHorizontal: 12,
        paddingVertical: yours ? 12 : 7,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: yours ? colors.borderStrong : "transparent",
        backgroundColor: yours ? stadium.fillChip : "transparent",
      }}
    >
      <View style={{ width: YOURS, alignItems: "center" }}>
        <FullBadge level={level} size={yours ? YOURS : 52} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", columnGap: 8, rowGap: 4, flexWrap: "wrap" }}>
          <DivisionWord level={level} size={yours ? 28 : 21} />
          {yours ? <Tag>{`${standing.who === "team" ? "YOUR TEAM" : "YOU"} · ${standing.elo}`}</Tag> : null}
        </View>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>{range}</Text>
        {yours && standing.level !== null ? <DivisionProgress level={standing.level} elo={standing.elo} /> : null}
      </View>
      {gap === null ? null : (
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 14, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{`+${gap}`}</Text>
      )}
    </View>
  );
}

/**
 * The ladder, a native form sheet: the six Divisions, Diamond first, each with its badge and Elo.
 * Yours is bigger, with your Elo and the way to the next; the ones above say how far they are. It
 * ends with how low you can fall and keep yours. In Placement or Unranked, the empty ball's words
 * are on top and no row is marked.
 */
export function DivisionLadderScreen({ navigation, route }: Props) {
  const insets = useSafeAreaInsets();
  const { standing } = route.params;
  const keeps = cushionWords(standing);
  return (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 4 }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 4 }}>
        <Text accessibilityRole="header" style={{ flexShrink: 1, fontFamily: FONT.heading, fontSize: 28, textTransform: "uppercase", color: colors.textPrimary }}>
          Divisions
        </Text>
        <Button variant="plain" label="Done" onPress={() => navigation.goBack()} />
      </View>

      {standing.level === null ? (
        <View
          accessible
          accessibilityLabel={standingLabel(standing)}
          style={{ padding: 14, marginBottom: 6, borderRadius: 18, backgroundColor: stadium.fillChip }}
        >
          <EmptyStanding standing={standing} />
        </View>
      ) : null}

      {ladderRungs(standing).map((rung) => (
        <Rung key={rung.level} rung={rung} standing={standing} />
      ))}

      {keeps ? (
        <Text style={{ paddingTop: 10, textAlign: "center", fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {keeps}
        </Text>
      ) : null}
    </ScrollView>
  );
}
