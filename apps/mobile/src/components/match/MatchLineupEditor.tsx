import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ConfirmDialog, ScreenState } from "@/components/screen";
import { Button } from "@/components/stadium";
import { Text } from "@/components/ui/text";
import { PortalHost } from "@rn-primitives/portal";
import { useEffect, useRef, useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@footconnect/api-client";
import type { FormatCode, MatchDetail, MatchTeamReplies } from "@footconnect/shared";
import { CircleAlert } from "lucide-react-native";
import { FORMATION_CONFIGS, FormationBoard } from "../team/FormationBoard";
import { LineupPlayerList } from "../team/LineupPlayerList";
import { api } from "../../lib/api";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { choosePlayer } from "../../lib/lineup";
import { keepOutWords, playersOut, startingDraft, teamRepliesAfter, type AnswersByPlayer } from "../../lib/match-replies";
import { useDialogOpen } from "../../lib/player-activity";
import { queryKeys } from "../../lib/query-keys";
import { useReplies } from "./useReplies";

/** A dialog must open inside the sheet: the app's own host draws behind it. */
const PORTAL_HOST = "match-lineup";

/**
 * The Captain's Lineup for one match, in a sheet: tap a position, then choose its Player. It starts
 * from the Lineup set for the match, otherwise the Team's saved one, without the Players who are
 * Out. Saving with one of them in it asks first.
 */
export function MatchLineupEditor({
  match,
  open,
  onClose,
  captainTeamId,
  captainTeamName,
}: {
  match: MatchDetail;
  open: boolean;
  onClose: () => void;
  captainTeamId: string;
  captainTeamName: string;
}) {
  const matchId = match.id;
  const queryClient = useQueryClient();
  useDialogOpen(open, onClose);
  const [selectedPosition, setSelectedPosition] = useState<string | null>(null);
  /** Null until everything it starts from has loaded. */
  const [draft, setDraft] = useState<Map<string, string> | null>(null);
  /** The question about the Players who are Out, while it's open. */
  const [keepQuestion, setKeepQuestion] = useState<string | null>(null);
  /** Changes each time the sheet opens, closes or goes away with its page, so a slow check never acts on a later opening. */
  const opening = useRef(0);
  const [lineupError, setLineupError] = useState<string | null>(null);

  const teamQuery = useQuery({ queryKey: queryKeys.team(captainTeamId), queryFn: () => api.getTeam(captainTeamId), enabled: open });
  const matchLineupsQuery = useQuery({
    queryKey: queryKeys.matchLineups(matchId),
    queryFn: () => api.getMatchLineups(matchId),
    enabled: open,
  });
  const matchLineup =
    (captainTeamId === match.homeTeamId ? matchLineupsQuery.data?.homeTeam : matchLineupsQuery.data?.awayTeam)?.current ?? null;
  const savedLineupsQuery = useQuery({
    queryKey: queryKeys.teamLineups(captainTeamId),
    queryFn: () => api.getTeamLineups(captainTeamId),
    enabled: open && Boolean(matchLineupsQuery.data) && !matchLineup,
  });
  const hasReplies = Boolean(match.viewerReplies?.some((entry) => entry.teamId === captainTeamId));
  const repliesQuery = useQuery({
    queryKey: queryKeys.matchReplies(matchId, captainTeamId),
    queryFn: () => api.getMatchReplies(matchId, captainTeamId),
    enabled: open && hasReplies,
  });
  const { changes } = useReplies(match);

  const members = teamQuery.data?.members ?? [];
  const answersIn = (replies: MatchTeamReplies | undefined): AnswersByPlayer =>
    hasReplies && replies
      ? new Map(teamRepliesAfter(replies, changes).players.map((player) => [player.userId, player.reply?.answer ?? null]))
      : null;
  const answers = answersIn(repliesQuery.data);
  const sources = [teamQuery, matchLineupsQuery, ...(matchLineup ? [] : [savedLineupsQuery]), ...(hasReplies ? [repliesQuery] : [])];
  // Not `isFetching`: a retry pauses while the app is in the background, with the old data still there.
  const loading = sources.some((source) => source.fetchStatus !== "idle");
  const ready = !loading && sources.every((source) => source.isSuccess);

  const formatCode = (match.format as FormatCode) || "FIVE_A_SIDE";
  const formationConfig = FORMATION_CONFIGS[formatCode] ?? FORMATION_CONFIGS.FIVE_A_SIDE;

  // Submit Lineup Mutation
  const submitLineupMutation = useMutation({
    /** Saves the Lineup, unless somebody in it is Out and the Captain must be asked first. */
    mutationFn: async ({ keepOut, from }: { keepOut: boolean; from: number }): Promise<{ saved: boolean; question?: string }> => {
      if (!captainTeamId || !match) {
        throw new Error("Missing captain team or match");
      }

      if (!keepOut && hasReplies && draft) {
        // Read again: a Player may have said Out while the sheet was open. If that fails, so does saving.
        const out = playersOut(draft, members, answersIn((await repliesQuery.refetch({ throwOnError: true })).data));
        if (opening.current !== from) return { saved: false };
        if (out.length > 0) return { saved: false, question: keepOutWords(out.map((player) => player.displayName)) };
      }

      const slotsPayload = formationConfig.positions
        .map((pos, idx) => {
          const uId = draft?.get(pos.code);
          if (!uId) return null;
          return {
            userId: uId,
            positionCode: pos.code,
            sortOrder: idx,
          };
        })
        .filter(
          (s): s is { userId: string; positionCode: string; sortOrder: number } => s !== null,
        );

      const hasExisting = !!matchLineup;

      await api.submitMatchLineup(matchId, captainTeamId, {
        formationCode: formationConfig.formationCode,
        slots: slotsPayload,
        replace: hasExisting ? true : undefined,
        reason: hasExisting ? "Lineup modified by captain" : undefined,
      });
      return { saved: true };
    },
    onSuccess: async ({ saved, question }) => {
      if (question) setKeepQuestion(question);
      if (!saved) return;
      // Invalidate queries by matchId
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.matchLineups(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() }),
      ]);
      onClose();
      setLineupError(null);
    },
    onError: async (err, { from }) => {
      // Only when the API refused: with it down, the match would fail to load too and take the sheet with it.
      if (err instanceof ApiError && err.status < 500) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) }),
          queryClient.invalidateQueries({ queryKey: queryKeys.matchLineups(matchId) }),
        ]);
      }
      if (opening.current === from) {
        setLineupError(err.message || "Couldn't save the lineup. Check every position and try again.");
      }
    },
  });

  // Start again each time the editor opens, once everything has loaded.
  useEffect(() => {
    setDraft(null);
    setSelectedPosition(null);
    setLineupError(null);
    setKeepQuestion(null);
    return () => {
      opening.current += 1;
    };
  }, [open]);
  useEffect(() => {
    if (!open || draft || !ready) return;
    const saved = savedLineupsQuery.data?.find((lineup) => lineup.format === formatCode);
    setDraft(startingDraft(matchLineup?.players ?? saved?.slots ?? [], members, answers));
  }, [open, draft, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (userId: string | null) => {
    if (selectedPosition) setDraft((old) => old && choosePlayer(old, selectedPosition, userId));
  };

  const filledCount = draft?.size ?? 0;
  const isLineupReady = filledCount === formationConfig.playerCount && Boolean(draft?.has("GK"));
  const positionConfig = formationConfig.positions.find((p) => p.code === selectedPosition);

  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => (keepQuestion ? setKeepQuestion(null) : onClose())}
    >
      <View className="bg-background flex-1">
        <View className="border-border flex-row items-center gap-3 border-b px-4 py-3">
          <View className="flex-1 gap-0.5">
            <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-xl">
              Set lineup
            </Text>
            <Text className="text-text-secondary text-sm">
              {captainTeamName} · {FORMAT_LABEL[match.format] ?? match.format}
            </Text>
          </View>
          <Button variant="plain" label="Close" onPress={onClose} />
        </View>

        <ScrollView contentContainerClassName="gap-4 px-4 pb-10 pt-4">
          <View accessibilityLiveRegion="polite" collapsable={false}>
            {lineupError ? (
              <Alert variant="destructive" icon={CircleAlert}>
                <AlertTitle>Couldn't save the lineup</AlertTitle>
                <AlertDescription>{lineupError}</AlertDescription>
              </Alert>
            ) : null}
          </View>

          {draft ? (
            <>
              <Text className="text-text-secondary text-base tabular-nums">
                Tap a position to choose a Player. {filledCount} of {formationConfig.playerCount} chosen.
              </Text>

              <FormationBoard
                format={formatCode}
                slots={Array.from(draft.entries()).map(([pos, uId], idx) => ({
                  positionCode: pos,
                  userId: uId,
                  sortOrder: idx,
                }))}
                members={members}
                answers={answers}
                selectedPositionCode={selectedPosition}
                onSlotPress={(pos) => {
                  // The Lineup being saved can't change under the question.
                  if (!submitLineupMutation.isPending) setSelectedPosition((old) => (old === pos ? null : pos));
                }}
                interactive
              />

              {selectedPosition && positionConfig ? (
                <LineupPlayerList
                  positionLabel={`${positionConfig.label} (${positionConfig.code})`}
                  members={members}
                  answers={answers}
                  slots={draft}
                  positionCode={selectedPosition}
                  onPick={(userId) => {
                    choose(userId);
                    setSelectedPosition(null);
                  }}
                  onClear={() => choose(null)}
                />
              ) : null}

              <Button
                variant={isLineupReady ? "lime" : "missing"}
                label={isLineupReady ? "Save lineup" : `Choose all ${formationConfig.playerCount} positions`}
                busy={submitLineupMutation.isPending}
                disabled={!isLineupReady}
                onPress={() => {
                  setSelectedPosition(null);
                  submitLineupMutation.mutate({ keepOut: false, from: opening.current });
                }}
              />
            </>
          ) : loading || ready ? (
            <ScreenState state="loading" />
          ) : (
            <ScreenState
              state="error"
              onRetry={() => sources.forEach((source) => void (source.isSuccess ? null : source.refetch()))}
            />
          )}
        </ScrollView>
        <ConfirmDialog
          open={open && keepQuestion !== null}
          onOpenChange={(asking) => {
            if (!asking) setKeepQuestion(null);
          }}
          title={keepQuestion ?? ""}
          description="Keep them in the Lineup?"
          confirmLabel="Keep them"
          cancelLabel="Change the Lineup"
          onConfirm={() => submitLineupMutation.mutate({ keepOut: true, from: opening.current })}
          portalHost={PORTAL_HOST}
        />
        <PortalHost name={PORTAL_HOST} />
      </View>
    </Modal>
  );
}
