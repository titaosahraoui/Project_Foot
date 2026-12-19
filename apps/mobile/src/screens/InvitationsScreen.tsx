import { ScreenState } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { ScrollView, View } from "react-native";
import { PlayerAvatar } from "../components/team";
import { api } from "../lib/api";
import { queryKeys } from "../lib/query-keys";

/** Invitations to join a Team: Join or Decline each one. */
export function InvitationsScreen() {
  const queryClient = useQueryClient();
  const list = useQuery({ queryKey: queryKeys.invitations, queryFn: () => api.getInvitations() });

  const settle = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.invitations }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myTeams }),
    ]);
  const accept = useMutation({ mutationFn: (id: string) => api.acceptInvitation(id), onSettled: settle });
  const decline = useMutation({ mutationFn: (id: string) => api.declineInvitation(id), onSettled: settle });
  const busy = accept.isPending || decline.isPending;

  const body = (() => {
    if (list.isPending) return <ScreenState state="loading" />;
    if (list.isError) return <ScreenState state="error" onRetry={() => void list.refetch()} />;
    if (list.data.length === 0) {
      return (
        <ScreenState
          state="empty"
          title="No invitations"
          message="When a Captain invites you to a Team, it shows up here."
        />
      );
    }
    return list.data.map((inv, i) => (
      <View key={inv.id} className="gap-3 py-3">
        {i > 0 ? <Separator className="mb-3" /> : null}
        <View className="flex-row items-center gap-3">
          <PlayerAvatar name={inv.team.name} />
          <View className="flex-1 gap-0.5">
            <Text className="font-sans-medium text-foreground text-base">{inv.team.name}</Text>
            <Text className="text-muted-foreground text-sm">Invited by {inv.inviter.displayName}</Text>
          </View>
        </View>
        <View className="flex-row gap-3">
          <Button
            variant="outline"
            className="h-auto min-h-11 flex-1"
            disabled={busy}
            onPress={() => accept.mutate(inv.id)}
            accessibilityLabel={`Join ${inv.team.name}`}
          >
            <Text>Join</Text>
          </Button>
          <Button
            variant="ghost"
            className="h-auto min-h-11 flex-1"
            disabled={busy}
            onPress={() => decline.mutate(inv.id)}
            accessibilityLabel={`Decline ${inv.team.name}`}
          >
            <Text>Decline</Text>
          </Button>
        </View>
      </View>
    ));
  })();

  return (
    <ScrollView className="bg-transparent flex-1" contentContainerClassName="px-4 pb-10 pt-4">
      {accept.isError || decline.isError ? (
        <View accessibilityLiveRegion="polite" className="pb-3">
          <Text className="text-destructive text-sm">Couldn't answer that invitation. Try again.</Text>
        </View>
      ) : null}
      {body}
    </ScrollView>
  );
}
