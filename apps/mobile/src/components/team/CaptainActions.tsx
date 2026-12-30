import { ChoiceSelect, FormField, type InputRef } from "@/components/forms";
import { ConfirmDialog } from "@/components/screen";
import { Button } from "@/components/stadium";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { formatPlayerCode, type InviteInput, type PlayerCard, type TeamDetail } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, View } from "react-native";
import { api } from "../../lib/api";
import { problemCountAnnouncement, problemFor } from "../../lib/form-problems";
import { useOccupied } from "../../lib/player-activity";
import { queryKeys } from "../../lib/query-keys";
import { checkInvite } from "../../lib/team-forms";
import { InviteTeam } from "./InviteTeam";

function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : "Check your connection and try again.";
}

/** Announces how many problems a failed submit found; each field's own message is a live region. */
function announceProblems(count: number) {
  if (Platform.OS !== "web") {
    AccessibilityInfo.announceForAccessibilityWithOptions(problemCountAnnouncement(count), { queue: true });
  }
}

/** A hairline between two groups. */
function Rule() {
  return <View style={{ height: 1, backgroundColor: colors.borderSubtle }} />;
}

/** A heading for one group of the Captain's actions. */
function GroupTitle({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-base">
      {children}
    </Text>
  );
}

/** A result line that a screen reader hears when it changes. */
function Outcome({ error, success }: { error?: string; success?: string }) {
  return (
    <View accessibilityLiveRegion="polite" collapsable={false}>
      {error ? <Text className="text-destructive text-sm">{error}</Text> : null}
      {!error && success ? <Text className="text-success text-sm">{success}</Text> : null}
    </View>
  );
}

function InviteForm({ teamId }: { teamId: string }) {
  const [invitee, setInvitee] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const ref = React.useRef<InputRef>(null);
  useOccupied(invitee !== "");
  const invite = useMutation({
    mutationFn: (input: InviteInput) => api.inviteToTeam(teamId, input),
    onSuccess: (_data, input) => {
      setInvitee("");
      setAttempted(false);
      setSentTo("email" in input ? input.email : formatPlayerCode(input.playerCode));
    },
  });
  // Problems appear after the first submit, then update as the Captain types.
  const checked = checkInvite(invitee);
  const problems = attempted && !checked.ok ? checked.problems : [];
  const send = () => {
    setAttempted(true);
    if (!checked.ok) {
      ref.current?.focus();
      announceProblems(checked.problems.length);
      return;
    }
    setSentTo(null);
    invite.mutate(checked.input);
  };
  const inviteeError = problemFor(problems, "invitee");
  return (
    <View className="gap-3">
      <GroupTitle>Invite a Player</GroupTitle>
      <FormField label="Email address or Player code" nativeID="invitee" error={inviteeError}>
        <Input
          ref={ref}
          value={invitee}
          onChangeText={setInvitee}
          aria-labelledby="invitee"
          accessibilityLabel="Email address or Player code"
          aria-invalid={Boolean(inviteeError)}
          className={inviteeError ? "border-destructive" : undefined}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect={false}
          keyboardType="email-address"
          returnKeyType="send"
          onSubmitEditing={send}
        />
      </FormField>
      <Outcome
        error={invite.isError ? `Couldn't send the invitation. ${errorText(invite.error)}` : undefined}
        success={sentTo ? `Invitation sent to ${sentTo}.` : undefined}
      />
      <Button variant="outline" label="Send invitation" busy={invite.isPending} onPress={send} />
    </View>
  );
}

/** Choose another Player, then confirm: transfer the Captaincy, or remove them from the Team. */
function MemberActionForm({
  id,
  title,
  label,
  buttonLabel,
  others,
  confirm,
  run,
  successText,
}: {
  id: string;
  title: string;
  label: string;
  buttonLabel: string;
  others: readonly PlayerCard[];
  confirm: (p: PlayerCard) => { title: string; description: string; confirmLabel: string };
  run: (p: PlayerCard) => Promise<unknown>;
  successText: (p: PlayerCard) => string;
}) {
  const [userId, setUserId] = React.useState("");
  const [attempted, setAttempted] = React.useState(false);
  const [asking, setAsking] = React.useState(false);
  const [done, setDone] = React.useState<string | null>(null);
  useOccupied(userId !== "");
  const player = others.find((p) => p.userId === userId);
  const action = useMutation({
    mutationFn: (p: PlayerCard) => run(p),
    onSuccess: (_d, p) => {
      setDone(successText(p));
      setUserId("");
      setAttempted(false);
    },
  });
  const problem = attempted && !player ? "Choose a Player." : undefined;
  const start = () => {
    setAttempted(true);
    if (!player) {
      announceProblems(1);
      return;
    }
    setDone(null);
    setAsking(true);
  };
  const dialog = player ? confirm(player) : null;
  return (
    <View className="gap-3">
      <GroupTitle>{title}</GroupTitle>
      <FormField label={label} nativeID={id} error={problem}>
        <ChoiceSelect
          nativeID={id}
          label={label}
          choices={others.map((p) => ({ value: p.userId, label: p.displayName }))}
          value={userId}
          onChange={setUserId}
          invalid={Boolean(problem)}
        />
      </FormField>
      <Outcome error={action.isError ? errorText(action.error) : undefined} success={done ?? undefined} />
      <Button variant="outline" label={buttonLabel} busy={action.isPending} onPress={start} />
      {dialog && player ? (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={dialog.title}
          description={dialog.description}
          confirmLabel={dialog.confirmLabel}
          onConfirm={() => action.mutate(player)}
        />
      ) : null}
    </View>
  );
}

/**
 * The Captain's actions, grouped in the Team's "Captain's actions" panel: share the Team link, invite a Player, transfer the Captaincy,
 * remove a Player, and archive or reactivate the Team.
 */
function CaptainActions({
  team,
  viewerId,
  inviteShownFirst,
}: {
  team: TeamDetail;
  viewerId: string;
  /** The page starts with "Invite your Team", so it isn't here too. */
  inviteShownFirst: boolean;
}) {
  const queryClient = useQueryClient();
  const [askArchive, setAskArchive] = React.useState(false);
  // Removing a Player replaces it, so the old one mustn't stay on screen.
  const resetLink = () => queryClient.resetQueries({ queryKey: queryKeys.teamLink(team.id) });
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.team(team.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.myTeams }),
      queryClient.invalidateQueries({ queryKey: queryKeys.teamLineups(team.id) }),
      resetLink(),
    ]);
  const others = team.members.filter((m) => m.userId !== viewerId);
  const archived = team.status === "ARCHIVED";

  const lifecycle = useMutation({
    mutationFn: () => (archived ? api.reactivateTeam(team.id) : api.archiveTeam(team.id)),
    onSettled: refresh,
  });

  return (
    <View className="gap-6">
      {archived || inviteShownFirst ? null : (
        <>
          <View className="gap-3">
            <GroupTitle>Invite your Team</GroupTitle>
            <InviteTeam team={team} />
          </View>
          <Rule />
        </>
      )}
      {archived ? null : <InviteForm teamId={team.id} />}
      {others.length > 0 ? (
        <>
          <Rule />
          <MemberActionForm
            id="transfer-captaincy"
            title="Transfer the Captaincy"
            label="New Captain"
            buttonLabel="Transfer the Captaincy"
            others={others}
            confirm={(p) => ({
              title: `Make ${p.displayName} Captain?`,
              description: "You'll stay in the Team as a Player. Only the new Captain can give it back.",
              confirmLabel: "Transfer",
            })}
            run={async (p) => {
              await api.transferTeamCaptain(team.id, { newCaptainUserId: p.userId });
              await refresh();
            }}
            successText={(p) => `${p.displayName} is now the Captain.`}
          />
          <Rule />
          <MemberActionForm
            id="remove-player"
            title="Remove a Player"
            label="Player"
            buttonLabel="Remove from the Team"
            others={others}
            confirm={(p) => ({
              title: `Remove ${p.displayName}?`,
              description: `${p.displayName} leaves ${team.name} and its lineups.`,
              confirmLabel: "Remove",
            })}
            run={async (p) => {
              try {
                await api.removeTeamMember(team.id, p.userId);
              } catch (error) {
                // It may have worked with only the answer lost.
                void resetLink();
                throw error;
              }
              await refresh();
            }}
            successText={(p) => `${p.displayName} was removed.`}
          />
        </>
      ) : null}
      <Rule />
      <View className="gap-3">
        <GroupTitle>{archived ? "Reactivate the Team" : "Archive the Team"}</GroupTitle>
        <Text className="text-text-secondary text-base">
          {archived
            ? "The Team can publish availability and receive challenges again."
            : "An archived Team can't publish availability or receive challenges. Its matches and Elo stay."}
        </Text>
        <Outcome error={lifecycle.isError ? errorText(lifecycle.error) : undefined} />
        <Button
          variant="outline"
          label={archived ? "Reactivate" : "Archive"}
          busy={lifecycle.isPending}
          onPress={() => (archived ? lifecycle.mutate() : setAskArchive(true))}
        />
        <ConfirmDialog
          open={askArchive}
          onOpenChange={setAskArchive}
          title={`Archive ${team.name}?`}
          description="You can reactivate it at any time."
          confirmLabel="Archive"
          onConfirm={() => lifecycle.mutate()}
        />
      </View>
    </View>
  );
}

export { CaptainActions };
