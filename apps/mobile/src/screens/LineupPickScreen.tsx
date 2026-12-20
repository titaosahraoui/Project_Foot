import { ScreenState } from "@/components/screen";
import { Button, Eyebrow } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import { CommonActions } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { Eraser } from "lucide-react-native";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PlayerCardTile } from "../components/team";
import { api } from "../lib/api";
import { matchesPlayedLabel, pickNote, positionFor } from "../lib/lineup";
import { queryKeys } from "../lib/query-keys";
import { isCaptainMember, orderTeamMembers } from "../lib/team-summary";
import { FONT } from "../theme/font-names";
import type { LineupPickResult, SharedPagesParamList } from "../navigation";

type Props = NativeStackScreenProps<SharedPagesParamList, "LineupPick">;

const COLUMNS = 3;
const GAP = 12;
const PADDING = 20;

/**
 * The pick sheet: every Player's card for one position, each saying where the Player is now
 * ("Now at LB. Choosing moves them here"), and Clear position. Choosing hands the Player back to
 * the page that opened the sheet, which springs the new card in, and closes the sheet.
 */
export function LineupPickScreen({ route, navigation }: Props) {
  const { teamId, format, positionCode, draft, sourceKey } = route.params;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const teamQuery = useQuery({ queryKey: queryKeys.team(teamId), queryFn: () => api.getTeam(teamId) });

  const position = positionFor(format, positionCode);
  const slots = new Map(draft);
  const where = new Map(draft.map(([pos, userId]) => [userId, pos]));
  const cardWidth = Math.min(116, (Math.min(width, 560) - PADDING * 2 - GAP * (COLUMNS - 1)) / COLUMNS);

  const choose = (userId: string | null) => {
    const pick: LineupPickResult = { teamId, format, positionCode, userId, at: Date.now() };
    navigation.dispatch({ ...CommonActions.setParams({ pick }), source: sourceKey });
    navigation.goBack();
  };

  return (
    <ScrollView
      className="bg-background"
      contentContainerStyle={{ padding: PADDING, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16 }}
    >
      <View accessible accessibilityRole="header" accessibilityLabel={`Choose a Player for ${position?.label ?? positionCode}`} style={{ gap: 2 }}>
        <Eyebrow>Choose a Player for</Eyebrow>
        <Text style={{ fontFamily: FONT.heading, fontSize: 28, textTransform: "uppercase", color: colors.textPrimary }}>
          {position ? `${position.label} · ${position.code}` : positionCode}
        </Text>
      </View>

      {teamQuery.isPending ? (
        <ScreenState state="loading" />
      ) : teamQuery.isError ? (
        <ScreenState state="error" onRetry={() => void teamQuery.refetch()} />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: GAP }}>
          {orderTeamMembers(teamQuery.data.members).map((m) => {
            const now = where.get(m.userId);
            const note = pickNote(now, positionCode);
            const captain = isCaptainMember(m);
            const here = now === positionCode;
            return (
              <View key={m.userId} style={{ width: cardWidth, gap: 6 }}>
                <PlayerCardTile
                  width={cardWidth}
                  code={now ?? m.primaryPosition ?? "SUB"}
                  line={(now ? positionFor(format, now)?.line : undefined) ?? "bench"}
                  player={m}
                  isCaptain={captain}
                  label={[m.displayName, captain ? "Captain" : undefined, matchesPlayedLabel(m.verifiedAppearances), note].filter(Boolean).join(", ")}
                  hint={here ? undefined : `Chooses ${m.displayName} for ${position?.label ?? positionCode}`}
                  onPress={() => (here ? navigation.goBack() : choose(m.userId))}
                />
                <Text
                  importantForAccessibility="no"
                  aria-hidden
                  numberOfLines={3}
                  style={{ fontFamily: FONT.sansMedium, fontSize: 12, lineHeight: 16, color: here ? colors.textPrimary : colors.textSecondary }}
                >
                  {note}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {slots.has(positionCode) ? (
        <Button variant="outline" label="Clear position" icon={Eraser} onPress={() => choose(null)} />
      ) : null}
    </ScrollView>
  );
}
