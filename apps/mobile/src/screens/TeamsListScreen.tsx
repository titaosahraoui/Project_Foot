import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { colors, spacing } from "@footconnect/ui";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { countPendingInvitations, summarizeTeamForList } from "../lib/team-summary";
import { Avatar, Badge, Button, Card, Icon, Text } from "../components/legacy";
import { TeamListSkeleton } from "../components/team";
import type { TeamsStackParamList } from "../navigation";

type Props = NativeStackScreenProps<TeamsStackParamList, "TeamsList">;

export function TeamsListScreen({ navigation }: Props) {
  const { user } = useAuth();
  const { data, isLoading, isRefetching, error, refetch } = useQuery({
    queryKey: ["myTeams"],
    queryFn: () => api.getMyTeams(),
  });
  const { data: invitations } = useQuery({
    queryKey: ["invitations"],
    queryFn: () => api.getInvitations(),
  });
  const pendingCount = countPendingInvitations(invitations);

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
          accessibilityLabel={
            pendingCount > 0
              ? `${pendingCount} pending team ${pendingCount === 1 ? "invitation" : "invitations"}. Open invitations`
              : "Team invitations. None pending"
          }
        >
          <Card glow={pendingCount > 0} style={styles.row}>
            <Icon name="bell" color={pendingCount > 0 ? colors.brand : colors.textSecondary} />
            <Text variant="titleS" style={styles.flex}>
              {pendingCount > 0
                ? `${pendingCount} pending ${pendingCount === 1 ? "invitation" : "invitations"}`
                : "Invitations"}
            </Text>
            <Icon name="chevron-right" color={colors.textSecondary} />
          </Card>
        </Pressable>

        <Text variant="overline" color={colors.textSecondary} style={{ marginTop: spacing.xs }}>
          Your teams
        </Text>

        {isLoading ? (
          <TeamListSkeleton />
        ) : error ? (
          <Card style={styles.centerBox}>
            <Icon name="alert-triangle" size={24} color={colors.danger} />
            <Text variant="titleS" color={colors.danger} style={{ marginTop: spacing.xs }}>
              Could not load your teams
            </Text>
            <Text variant="caption" color={colors.textSecondary} style={styles.centerText}>
              {error instanceof Error ? error.message : "Network error"}
            </Text>
            <Button label="Try again" size="sm" onPress={() => void refetch()} style={{ marginTop: spacing.sm }} />
          </Card>
        ) : data && data.length > 0 ? (
          data.map((t) => {
            const s = summarizeTeamForList(t, user?.id);
            return (
              <Pressable
                key={t.id}
                onPress={() => navigation.navigate("TeamDetail", { teamId: t.id })}
                accessibilityRole="button"
                accessibilityLabel={`${t.name}. You are ${s.viewerIsCaptain ? "the Captain" : "a member"}. ${s.playersLabel}. ${
                  s.rating.isRated ? `Rating ${s.rating.label}` : "Unranked"
                }.`}
              >
                <Card style={styles.row}>
                  <Avatar name={t.name} uri={t.logoUrl} size={48} ring={s.viewerIsCaptain} />
                  <View style={styles.flex}>
                    <Text variant="titleS" numberOfLines={2}>
                      {t.name}
                    </Text>
                    <Text variant="caption" color={colors.textSecondary}>
                      {s.playersLabel} · {s.record}
                    </Text>
                    <View style={styles.chips}>
                      <Badge label={s.positionLabel} tone={s.viewerIsCaptain ? "brand" : "neutral"} />
                      {s.rating.isRated ? (
                        <Badge label={`${s.rating.label} Elo`} tone="win" />
                      ) : (
                        <Badge label={s.rating.label} tone="unranked" />
                      )}
                    </View>
                  </View>
                  <Icon name="chevron-right" color={colors.textSecondary} />
                </Card>
              </Pressable>
            );
          })
        ) : (
          <Card style={styles.centerBox}>
            <Icon name="users" size={28} color={colors.textSecondary} />
            <Text variant="titleS" style={{ marginTop: spacing.xs }}>
              You are not in a team yet
            </Text>
            <Text variant="body" color={colors.textSecondary} style={styles.centerText}>
              Create a team to start challenging others, or ask a Captain to invite you by email.
            </Text>
            <View style={styles.emptyActions}>
              <Button label="Create a team" onPress={() => navigation.navigate("CreateTeam")} />
              <Button
                label="Check invitations"
                variant="secondary"
                onPress={() => navigation.navigate("Invitations")}
              />
            </View>
          </Card>
        )}

        <Pressable
          onPress={() => navigation.navigate("Leaderboard")}
          accessibilityRole="button"
          accessibilityLabel="Algiers Leaderboard"
        >
          <Card style={styles.row}>
            <Icon name="trophy" color={colors.primaryContainer} />
            <Text variant="titleS" style={styles.flex}>
              Algiers Leaderboard
            </Text>
            <Icon name="chevron-right" color={colors.textSecondary} />
          </Card>
        </Pressable>
      </ScrollView>

      <View style={styles.footer}>
        <Button label="Create team" onPress={() => navigation.navigate("CreateTeam")} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyActions: { alignSelf: "stretch", gap: spacing.xs, marginTop: spacing.sm },
  screen: { flex: 1, backgroundColor: colors.bgBase },
  content: { padding: spacing.gutter, gap: spacing.sm },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 56 },
  flex: { flex: 1, gap: spacing.base },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.base },
  centerBox: { alignItems: "center", paddingVertical: spacing.md },
  centerText: { textAlign: "center", marginTop: spacing.base },
  footer: { padding: spacing.gutter, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
});
