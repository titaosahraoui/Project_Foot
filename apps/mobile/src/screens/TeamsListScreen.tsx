import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, View } from "react-native";
import { ScrollView } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { colors, spacing } from "@footconnect/ui";
import { api } from "../lib/api";
import { Badge, Button, Card, Icon, Text } from "../components/ui";
import type { SquadStackParamList } from "../navigation";

type Props = NativeStackScreenProps<SquadStackParamList, "TeamsList">;

export function TeamsListScreen({ navigation }: Props) {
  const { data, isLoading, isRefetching, error, refetch } = useQuery({
    queryKey: ["myTeams"],
    queryFn: () => api.getMyTeams(),
  });

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => void refetch()}
            tintColor={colors.brand}
            colors={[colors.brand]}
          />
        }
      >
        <Pressable
          onPress={() => navigation.navigate("Invitations")}
          accessibilityRole="button"
          accessibilityLabel="Team Invitations"
        >
          <Card style={styles.row}>
            <Icon name="bell" color={colors.brand} />
            <Text variant="titleS" style={{ flex: 1 }}>
              Invitations
            </Text>
            <Icon name="chevron-right" color={colors.textMuted} />
          </Card>
        </Pressable>

        <Pressable
          onPress={() => navigation.navigate("Leaderboard")}
          accessibilityRole="button"
          accessibilityLabel="Algiers Leaderboard Standings"
        >
          <Card style={styles.row}>
            <Icon name="trophy" color={colors.primaryContainer} />
            <Text variant="titleS" style={{ flex: 1 }}>
              Algiers Leaderboard
            </Text>
            <Badge label="Standings" tone="brand" />
            <Icon name="chevron-right" color={colors.textMuted} />
          </Card>
        </Pressable>

        <Text variant="overline" style={{ marginTop: spacing.sm }}>
          Your squads
        </Text>

        {isLoading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator color={colors.brand} style={{ marginTop: spacing.lg }} />
            <Text variant="caption" color={colors.textMuted} style={{ marginTop: 8 }}>
              Loading squads.
            </Text>
          </View>
        ) : error ? (
          <Card style={styles.centerBox}>
            <Icon name="alert-triangle" size={24} color={colors.danger} />
            <Text variant="titleS" color={colors.danger} style={{ marginTop: 6 }}>
              Failed to load squads
            </Text>
            <Text variant="caption" color={colors.textMuted} style={{ textAlign: "center", marginTop: 4 }}>
              {error instanceof Error ? error.message : "Network error"}
            </Text>
            <Button
              label="RETRY"
              size="sm"
              onPress={() => void refetch()}
              style={{ marginTop: spacing.sm }}
            />
          </Card>
        ) : data && data.length > 0 ? (
          data.map((t) => (
            <Pressable
              key={t.id}
              onPress={() => navigation.navigate("TeamDetail", { teamId: t.id })}
              accessibilityRole="button"
              accessibilityLabel={`${t.name}, ${t.memberCount} players, ${t.competitive?.rating ?? t.skillRating ?? 1000} Elo`}
            >
              <Card style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Text variant="titleS">{t.name}</Text>
                  <Text variant="caption">
                    {t.memberCount} {t.memberCount === 1 ? "player" : "players"} · {t.competitive?.rating ?? t.skillRating ?? 1000} ELO
                  </Text>
                </View>
                <Badge
                  label={
                    t.competitive
                      ? `${t.competitive.wins}W ${t.competitive.draws}D ${t.competitive.losses}L`
                      : `${t.wins ?? 0}W ${t.losses ?? 0}L`
                  }
                />
                <Icon name="chevron-right" color={colors.textMuted} />
              </Card>
            </Pressable>
          ))
        ) : (
          <Card>
            <Text variant="body" color={colors.textSecondary}>
              No squads yet — create your first below.
            </Text>
          </Card>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Create squad" onPress={() => navigation.navigate("CreateTeam")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgBase },
  content: { padding: spacing.gutter, gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48 },
  centerBox: { alignItems: "center", paddingVertical: spacing.md },
  footer: { padding: spacing.gutter, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
});
