import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { useEffect, useState } from "react";
import { Modal, ScrollView, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormatCode, MatchDetail, MatchLineupSnapshot, TeamDetail } from "@footconnect/shared";
import { CircleAlert } from "lucide-react-native";
import { FORMATION_CONFIGS, FormationBoard } from "../team/FormationBoard";
import { LineupPlayerList } from "../team/LineupPlayerList";
import { api } from "../../lib/api";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { queryKeys } from "../../lib/query-keys";

/** The Captain's lineup for one match, in a sheet: tap a position, then choose its Player. */
export function MatchLineupEditor({
  match,
  open,
  onClose,
  captainTeamId,
  captainTeamName,
  currentCaptainSnapshot,
}: {
  match: MatchDetail;
  open: boolean;
  onClose: () => void;
  captainTeamId: string;
  captainTeamName: string;
  currentCaptainSnapshot: MatchLineupSnapshot | null;
}) {
  const matchId = match.id;
  const queryClient = useQueryClient();
  const [selectedPosition, setSelectedPosition] = useState<string | null>(null);
  const [draftSlots, setDraftSlots] = useState<Map<string, string>>(new Map());
  const [lineupError, setLineupError] = useState<string | null>(null);

  const { data: captainTeam } = useQuery<TeamDetail>({
    queryKey: queryKeys.team(captainTeamId),
    queryFn: () => api.getTeam(captainTeamId),
    enabled: open,
  });

  const formatCode = (match.format as FormatCode) || "FIVE_A_SIDE";
  const formationConfig = FORMATION_CONFIGS[formatCode] ?? FORMATION_CONFIGS.FIVE_A_SIDE;

  // Submit Lineup Mutation
  const submitLineupMutation = useMutation({
    mutationFn: async () => {
      if (!captainTeamId || !match) {
        throw new Error("Missing captain team or match");
      }

      const slotsPayload = formationConfig.positions
        .map((pos, idx) => {
          const uId = draftSlots.get(pos.code);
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

      const hasExisting = !!currentCaptainSnapshot;

      return api.submitMatchLineup(matchId, captainTeamId, {
        formationCode: formationConfig.formationCode,
        slots: slotsPayload,
        replace: hasExisting ? true : undefined,
        reason: hasExisting ? "Lineup modified by captain" : undefined,
      });
    },
    onSuccess: async () => {
      // Invalidate queries by matchId
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.matchLineups(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myMatches() }),
      ]);
      onClose();
      setLineupError(null);
    },
    onError: async (err: any) => {
      // Refresh match and lineup state on error to sync with server truth (stale state prevention)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.match(matchId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.matchLineups(matchId) }),
      ]);
      setLineupError(
        err?.message || "Couldn't save the lineup. Check every position and try again.",
      );
    },
  });

  // Start from the current lineup each time the editor opens.
  useEffect(() => {
    if (!open) return;
    const existing = currentCaptainSnapshot;
    const initialMap = new Map<string, string>();
    if (existing?.players) {
      for (const p of existing.players) {
        initialMap.set(p.positionCode, p.userId);
      }
    }
    setDraftSlots(initialMap);
    setSelectedPosition(null);
    setLineupError(null);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAssignPlayer = (userId: string) => {
    if (!selectedPosition) return;
    setDraftSlots((prev) => {
      const next = new Map(prev);
      for (const [pos, id] of next.entries()) {
        if (id === userId) next.delete(pos);
      }
      next.set(selectedPosition, userId);
      return next;
    });
    setSelectedPosition(null);
  };

  const handleClearSlot = () => {
    if (!selectedPosition) return;
    setDraftSlots((prev) => {
      const next = new Map(prev);
      next.delete(selectedPosition);
      return next;
    });
  };

  const filledCount = draftSlots.size;
  const isLineupReady = filledCount === formationConfig.playerCount && draftSlots.has("GK");
  const positionConfig = formationConfig.positions.find((p) => p.code === selectedPosition);

  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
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
          <Button variant="ghost" className="h-auto min-h-11" onPress={onClose}>
            <Text>Close</Text>
          </Button>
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

          <Text className="text-text-secondary text-base tabular-nums">
            Tap a position to choose a Player. {filledCount} of {formationConfig.playerCount} chosen.
          </Text>

          <FormationBoard
            format={formatCode}
            slots={Array.from(draftSlots.entries()).map(([pos, uId], idx) => ({
              positionCode: pos,
              userId: uId,
              sortOrder: idx,
            }))}
            members={captainTeam?.members ?? []}
            selectedPositionCode={selectedPosition}
            onSlotPress={(pos) => setSelectedPosition((old) => (old === pos ? null : pos))}
            interactive
          />

          {selectedPosition && positionConfig ? (
            <LineupPlayerList
              positionLabel={`${positionConfig.label} (${positionConfig.code})`}
              members={captainTeam?.members ?? []}
              slots={draftSlots}
              positionCode={selectedPosition}
              onPick={handleAssignPlayer}
              onClear={handleClearSlot}
            />
          ) : null}

          <Button
            className="h-auto min-h-12 w-full"
            disabled={!isLineupReady || submitLineupMutation.isPending}
            onPress={() => submitLineupMutation.mutate()}
          >
            <Text>
              {submitLineupMutation.isPending
                ? "Saving…"
                : isLineupReady
                  ? "Save lineup"
                  : `Choose all ${formationConfig.playerCount} positions`}
            </Text>
          </Button>
        </ScrollView>
      </View>
    </Modal>
  );
}
