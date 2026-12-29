import { ApiProblem } from "@/components/auth";
import { ScreenState } from "@/components/screen";
import { Button, Crest, Entrance, raisedSurface } from "@/components/stadium";
import { colors } from "@footconnect/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { ScrollView, Text, View } from "react-native";
import { api } from "../lib/api";
import { noteWaitStarted } from "../lib/player-activity";
import { queryKeys } from "../lib/query-keys";
import { FONT } from "../theme/font-names";

/** Invitations to join a Team: each one a card with the Team's crest, who invited you, Join and Decline. */
export function InvitationsScreen() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: queryKeys.invitations, queryFn: () => api.getInvitations() });

  const settle = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myTeams }),
    ]);
  const accept = useMutation({ mutationFn: (id: string) => api.acceptInvitation(id), onSuccess: noteWaitStarted, onSettled: settle });
  const decline = useMutation({ mutationFn: (id: string) => api.declineInvitation(id), onSettled: settle });
  const busy = accept.isPending || decline.isPending;

  const body = (() => {
    if (list.isPending) return <ScreenState state="loading" />;
    if (list.isError) return <ScreenState state="error" onRetry={() => void list.refetch()} />;
    if (list.data.length === 0) {
      return <ScreenState state="empty" title="No invitations" message="When a Captain invites you to a Team, it shows up here." />;
    }
    return list.data.map((inv, i) => (
      <Entrance key={inv.id} index={i}>
        <View style={[raisedSurface, { padding: 16, gap: 14 }]}>
          <View
            accessible
            accessibilityLabel={`${inv.team.name}, invited by ${inv.inviter.displayName}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
          >
            <Crest teamId={inv.team.id} name={inv.team.name} size={44} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 22, textTransform: "uppercase", color: colors.textPrimary }}>
                {inv.team.name}
              </Text>
              <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, color: colors.textSecondary }}>
                Invited by {inv.inviter.displayName}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Button
              variant="outline"
              label="Join"
              accessibilityLabel={`Join ${inv.team.name}`}
              busy={accept.isPending && accept.variables === inv.id}
              disabled={busy}
              onPress={() => accept.mutate(inv.id)}
              style={{ flex: 1 }}
            />
            <Button
              variant="plain"
              label="Decline"
              accessibilityLabel={`Decline ${inv.team.name}`}
              disabled={busy}
              onPress={() => decline.mutate(inv.id)}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Entrance>
    ));
  })();

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 32, gap: 14 }}>
      <ApiProblem
        title="Couldn't answer that invitation"
        message={accept.isError || decline.isError ? "Check your connection and try again." : undefined}
      />
      {body}
    </ScrollView>
  );
}
