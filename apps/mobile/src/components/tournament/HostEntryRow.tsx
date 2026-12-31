import { ApiProblem } from "@/components/auth";
import { ConfirmDialog } from "@/components/screen";
import { Button, Crest, haptics, PressBounce } from "@/components/stadium";
import type { PlayerTournament, TournamentAction, TournamentEntry } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import { AccessibilityInfo, Platform, Text, View } from "react-native";
import { api } from "../../lib/api";
import { useCommandKeys } from "../../lib/idempotency";
import { entrantWords, feeActions, feeWords } from "../../lib/tournament-hosting";
import { FONT } from "../../theme/font-names";
import { refreshTournament, showEntry } from "./useTournamentQueries";

type Command = "accept" | "decline" | { paymentStatus: TournamentEntry["paymentStatus"] };

const errorText = (err: unknown): string => (err instanceof Error && err.message ? err.message : "Check your connection and try again.");

/**
 * A Team as its Host sees it, with their buttons: accept or decline one that waits, and mark the
 * Entry Fee of one that is in. What went wrong shows under the buttons that were pressed.
 */
export function HostEntryRow({
  tournament,
  entry,
  actions,
  canAccept,
  first,
  onOpenTeam,
  onRemove,
}: {
  tournament: PlayerTournament;
  entry: TournamentEntry;
  actions: ReadonlySet<TournamentAction>;
  /** Entries are open and a place is free. */
  canAccept: boolean;
  first: boolean;
  onOpenTeam: () => void;
  onRemove?: () => void;
}) {
  const queryClient = useQueryClient();
  const { keyFor, settle } = useCommandKeys();
  const [declining, setDeclining] = React.useState(false);
  const { team } = entry;
  const isWaiting = entry.state === "ASKED";
  const hasFee = tournament.entryFeeAmountMinor > 0;

  const command = useMutation({
    mutationFn: (what: Command) => {
      if (what === "accept") return api.acceptTournamentEntry(tournament.id, entry.id, keyFor(what));
      if (what === "decline") return api.declineTournamentEntry(tournament.id, entry.id, keyFor(what));
      return api.updateEntryFeePayment(tournament.id, entry.id, what);
    },
    onSuccess: (saved, what) => {
      settle();
      showEntry(queryClient, saved);
      if (what === "accept") haptics.success();
      // The row leaves its list with the button that was pressed, so both platforms are told.
      const news = what === "accept" ? "is in" : what === "decline" ? "is declined" : feeWords(saved, tournament.entryFeeAmountMinor);
      if (Platform.OS !== "web") AccessibilityInfo.announceForAccessibilityWithOptions(`${team.name}: ${news}`, { queue: true });
    },
    onError: (err) => {
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(errorText(err), { queue: true });
    },
    // Also after a refusal: the Team may have withdrawn, or the last place gone.
    onSettled: () => refreshTournament(queryClient, tournament.id),
  });
  const isBusy = (what: Command) => command.isPending && JSON.stringify(command.variables) === JSON.stringify(what);
  const button = (label: string, what: Command, onPress = () => command.mutate(what)) => (
    <Button
      key={label}
      label={label}
      accessibilityLabel={`${label}, ${team.name}`}
      busy={isBusy(what)}
      disabled={command.isPending}
      onPress={onPress}
      style={{ flexGrow: 1 }}
    />
  );

  const words = isWaiting ? entrantWords(team) : hasFee ? [feeWords(entry, tournament.entryFeeAmountMinor)] : [];
  const buttons = [
    ...(isWaiting && actions.has("answerTeams")
      ? [...(canAccept ? [button("Accept", "accept")] : []), button("Decline", "decline", () => setDeclining(true))]
      : []),
    ...(!isWaiting && hasFee && actions.has("markEntryFees")
      ? feeActions(entry, tournament.status).map(({ label, paymentStatus }) => button(label, { paymentStatus }))
      : []),
    ...(onRemove
      ? [
          <Button
            key="remove"
            label="Remove"
            accessibilityLabel={`Remove, ${team.name}`}
            disabled={command.isPending}
            onPress={onRemove}
            style={{ flexGrow: 1 }}
          />,
        ]
      : []),
  ];

  return (
    <View style={{ gap: 12, paddingVertical: 14, borderTopWidth: first ? 0 : 1, borderTopColor: colors.borderSubtle }}>
      <PressBounce
        role="button"
        accessibilityLabel={[team.name, ...words].join(", ")}
        accessibilityHint="Opens the Team"
        onPress={onOpenTeam}
        scaleTo={0.98}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 }}
      >
        <Crest teamId={team.id} name={team.name} size={34} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: FONT.sansBold, fontSize: 16, color: colors.textPrimary }}>{team.name}</Text>
          {words.length > 0 ? (
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 13, lineHeight: 18, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
              {words.join(" · ")}
            </Text>
          ) : null}
        </View>
      </PressBounce>
      {buttons.length > 0 ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{buttons}</View> : null}
      <ApiProblem title={command.isError ? "Couldn't save this" : undefined} message={command.isError ? errorText(command.error) : undefined} />
      <ConfirmDialog
        open={declining}
        onOpenChange={setDeclining}
        title={`Decline ${team.name}?`}
        description={`This can't be undone: a declined Team can't ask to enter ${tournament.name} again.`}
        confirmLabel="Decline"
        cancelLabel="Not yet"
        onConfirm={() => command.mutate("decline")}
      />
    </View>
  );
}
