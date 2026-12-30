import { ScreenState } from "@/components/screen";
import { Button, Crest, Eyebrow, PressBounce } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import { colors, stadium } from "@footconnect/ui";
import { CommonActions } from "@react-navigation/native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { useQuery } from "@tanstack/react-query";
import { Check, ChevronRight, Mail, Plus, Ticket } from "lucide-react-native";
import type * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { queryKeys } from "../lib/query-keys";
import { countPendingInvitations, summarizeTeamForList, teamTitleDetails } from "../lib/team-summary";
import { FONT } from "../theme/font-names";
import type { TeamsStackParamList } from "../navigation";

type Props = NativeStackScreenProps<TeamsStackParamList, "YourTeams">;

/**
 * Your Teams: a sheet over the Team tab listing your Teams (tap one to show it), Invitations with
 * its count, Have a Team code? and New Team. Each of those replaces the sheet with its page, so a sheet
 * never opens another.
 */
export function YourTeamsScreen({ route, navigation }: Props) {
  const { sourceKey, shownTeamId } = route.params;
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const teams = useQuery({ queryKey: queryKeys.myTeams, queryFn: () => api.getMyTeams() });
  const invitations = useQuery({ queryKey: queryKeys.invitations, queryFn: () => api.getInvitations() });
  const pending = countPendingInvitations(invitations.data);

  const show = (teamId: string) => {
    navigation.dispatch({ ...CommonActions.setParams({ teamId }), source: sourceKey });
    navigation.goBack();
  };

  return (
    <ScrollView className="bg-background" contentContainerStyle={{ padding: 20, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16 }}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 28, textTransform: "uppercase", color: colors.textPrimary }}>
        Your Teams
      </Text>

      {teams.isPending ? (
        <ScreenState state="loading" />
      ) : teams.isError ? (
        <ScreenState state="error" onRetry={() => void teams.refetch()} />
      ) : teams.data.length === 0 ? (
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, color: colors.textSecondary }}>You're not in a Team yet.</Text>
      ) : (
        <View style={{ gap: 8 }}>
          {teams.data.map((t) => {
            const s = summarizeTeamForList(t, user?.id);
            const details = [...teamTitleDetails(t.memberCount, s.viewerIsCaptain), s.rating.isRated ? `${s.rating.label}\u00a0Elo` : "Unranked"];
            const shown = t.id === shownTeamId;
            return (
              <PressBounce
                key={t.id}
                role="button"
                accessibilityLabel={[t.name, ...details, shown ? "shown now" : undefined].filter(Boolean).join(", ")}
                accessibilityState={{ selected: shown }}
                accessibilityHint={shown ? undefined : "Shows this Team in the Team tab"}
                onPress={() => show(t.id)}
                style={{
                  minHeight: 64,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  padding: 12,
                  borderRadius: 16,
                  backgroundColor: shown ? stadium.fillChip : stadium.fillFaint,
                  borderWidth: 1,
                  borderColor: shown ? colors.borderStrong : colors.borderDefault,
                }}
              >
                <Crest teamId={t.id} name={t.name} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 20, textTransform: "uppercase", color: colors.textPrimary }}>
                    {t.name}
                  </Text>
                  <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
                    {details.join("  ·  ")}
                  </Text>
                </View>
                {shown ? <Icon as={Check} aria-hidden color={colors.textPrimary} size={20} /> : null}
              </PressBounce>
            );
          })}
        </View>
      )}

      <View>
        <PageRow
          icon={Mail}
          title="Invitations"
          detail={pending > 0 ? `${pending} waiting for your answer` : "None waiting"}
          onPress={() => navigation.replace("Invitations")}
        />
        <PageRow
          icon={Ticket}
          title="Have a Team code?"
          detail="Join the Team it belongs to"
          onPress={() => navigation.replace("JoinTeam")}
        />
      </View>

      <Button variant="outline" label="New Team" icon={Plus} onPress={() => navigation.replace("CreateTeam")} />
    </ScrollView>
  );
}

/** A page the sheet leads to, and what waits there. */
function PageRow({
  icon,
  title,
  detail,
  onPress,
}: {
  icon: React.ComponentProps<typeof Icon>["as"];
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <PressBounce
      role="button"
      accessibilityLabel={`${title}, ${detail}`}
      onPress={onPress}
      style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 8 }}
    >
      <Icon as={icon} aria-hidden color={colors.textSecondary} size={20} />
      <View style={{ flex: 1, gap: 2 }}>
        <Eyebrow>{title}</Eyebrow>
        <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {detail}
        </Text>
      </View>
      <Icon as={ChevronRight} aria-hidden color={colors.textSecondary} size={18} />
    </PressBounce>
  );
}
