import { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, TouchableOpacity, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FormatCode, MatchDetail, MatchLineupSnapshot, TeamDetail } from "@footconnect/shared";
import { colors, radii, spacing } from "@footconnect/ui";
import { Avatar, Button, Card, Icon, Text } from "../legacy";
import { FORMATION_CONFIGS, FormationBoard } from "../team/FormationBoard";
import { api } from "../../lib/api";
import { FORMAT_LABEL } from "../../lib/booking-flow";
import { queryKeys } from "../../lib/query-keys";
import { fontFamily } from "../../theme/fonts";

/**
 * The Captain's lineup for one match, moved here from the old match page. It keeps today's
 * editor; slice 15.7 moves the lineup editors onto the kit.
 */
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

  const handleClearSlot = (posCode: string) => {
    setDraftSlots((prev) => {
      const next = new Map(prev);
      next.delete(posCode);
      return next;
    });
  };

  const filledCount = draftSlots.size;
  const isLineupReady = filledCount === formationConfig.playerCount && draftSlots.has("GK");

  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.modalScreen}>
        {/* Modal Header */}
        <View style={styles.modalHeader}>
          <View>
            <Text variant="headlineMd" color={colors.primaryContainer}>
              Set lineup
            </Text>
            <Text variant="caption" color={colors.onSurfaceVariant}>
              {captainTeamName} · {FORMAT_LABEL[match.format]} · {formationConfig.formationCode}
            </Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            style={styles.modalCloseBtn}
          >
            <Icon name="x" size={20} color={colors.onSurface} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalScrollContent}>
          {lineupError && (
            <View style={styles.modalError}>
              <Icon name="alert-triangle" size={16} color={colors.danger} />
              <Text variant="caption" color={colors.danger} style={{ flex: 1 }}>
                {lineupError}
              </Text>
            </View>
          )}

          {/* Instruction strip */}
          <View style={styles.instructionBanner}>
            <Icon name="info" size={16} color={colors.primaryContainer} />
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ flex: 1 }}>
              Tap a position to choose a Player.
              {` ${filledCount} of ${formationConfig.playerCount} chosen.`}
            </Text>
          </View>

          {/* Interactive Pitch Board */}
          <View style={styles.modalPitchWrap}>
            <FormationBoard
              format={formatCode}
              slots={Array.from(draftSlots.entries()).map(([pos, uId], idx) => ({
                positionCode: pos,
                userId: uId,
                sortOrder: idx,
              }))}
              members={captainTeam?.members ?? []}
              selectedPositionCode={selectedPosition}
              onSlotPress={(pos) => setSelectedPosition(pos)}
              interactive
            />
          </View>

          {/* Selected Position / Player Assignment Picker */}
          {selectedPosition && (
            <Card elite padded style={styles.pickerCard}>
              <View style={styles.pickerHeader}>
                <Text variant="labelSm" color={colors.primaryContainer}>
                  Position {selectedPosition}
                </Text>
                {draftSlots.has(selectedPosition) && (
                  <TouchableOpacity
                    onPress={() => handleClearSlot(selectedPosition)}
                    style={styles.clearSlotBtn}
                  >
                    <Text style={styles.clearSlotText}>Clear</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.playerPickerList}>
                {captainTeam?.members?.map((member) => {
                  const isAlreadyAssigned = Array.from(draftSlots.values()).includes(member.userId);
                  const isAssignedHere = draftSlots.get(selectedPosition) === member.userId;

                  return (
                    <TouchableOpacity
                      key={member.userId}
                      style={[
                        styles.playerPickerItem,
                        isAssignedHere && styles.playerPickerItemActive,
                      ]}
                      onPress={() => handleAssignPlayer(member.userId)}
                      activeOpacity={0.7}
                    >
                      <Avatar name={member.displayName} size={32} />
                      <View style={{ flex: 1 }}>
                        <Text variant="labelSm" color={colors.onSurface}>
                          {member.displayName}
                        </Text>
                        <Text variant="caption" color={colors.onSurfaceVariant}>
                          {member.primaryPosition ?? "Any position"}
                        </Text>
                      </View>
                      {isAssignedHere ? (
                        <Icon name="check" size={18} color={colors.primaryContainer} />
                      ) : isAlreadyAssigned ? (
                        <Text variant="caption" color={colors.onSurfaceVariant}>
                          Assigned
                        </Text>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </View>
            </Card>
          )}

          {/* Submit CTA */}
          <Button
            label={
              submitLineupMutation.isPending
                ? "Saving lineup…"
                : isLineupReady
                  ? "Save lineup"
                  : `Choose all ${formationConfig.playerCount} positions`
            }
            size="lg"
            glow={isLineupReady}
            disabled={!isLineupReady || submitLineupMutation.isPending}
            onPress={() => submitLineupMutation.mutate()}
            style={{ marginTop: spacing.md }}
          />
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalScreen: {
    flex: 1,
    backgroundColor: colors.bgBase,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  modalScrollContent: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: 40,
  },
  modalError: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 84, 73, 0.12)",
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.sm,
    padding: spacing.sm,
  },
  instructionBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.surfaceContainerHigh,
    padding: spacing.sm,
    borderRadius: radii.sm,
  },
  modalPitchWrap: {
    backgroundColor: colors.surfaceContainerHigh,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  pickerCard: {
    padding: spacing.sm,
  },
  pickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.xs,
  },
  clearSlotBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: colors.surfaceContainerHighest,
    borderRadius: radii.sm,
  },
  clearSlotText: {
    fontFamily: fontFamily.headline,
    fontSize: 10,
    color: colors.danger,
  },
  playerPickerList: {
    gap: 6,
    marginTop: 6,
  },
  playerPickerItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: colors.surfaceContainerHigh,
    padding: 8,
    borderRadius: radii.sm,
  },
  playerPickerItemActive: {
    borderWidth: 1,
    borderColor: colors.primaryContainer,
  },
});
