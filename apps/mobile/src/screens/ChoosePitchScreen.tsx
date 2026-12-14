import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { usePreventRemove, type NavigationAction } from "@react-navigation/native";
import type {
  AvailableSlot,
  GameOption,
  MatchChallengeDetail,
  Pitch,
} from "@footconnect/shared";
import { formatPitchPrice } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import type { PlayStackParamList } from "../navigation";
import { api } from "../lib/api";
import {
  formatAlgiersDateTime,
  formatAlgiersTimeRange,
  getChallengeDeadlineInfo,
} from "../lib/algiers-time";
import { formatApproximateArea } from "../lib/approximate-area";
import {
  calculateDistanceKm,
  formatDistance,
} from "../lib/geo";
import {
  formatAlgiersTime,
  formatPitchFormat,
  formatPitchSurface,
} from "../lib/format-pitch";
import { executeGuardedAction } from "../lib/action-guard";
import {
  groupSlotsByAlgiersDay,
  recoverFromBookingError,
  selectableGameOptions,
} from "../lib/booking-flow";
import { useIdempotencyKey } from "../lib/idempotency";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Text,
} from "../components/legacy";

type Props = NativeStackScreenProps<PlayStackParamList, "ChoosePitch">;

export function ChoosePitchScreen({ route, navigation }: Props) {
  const { challengeId, challenge: initialChallenge } = route.params;
  const queryClient = useQueryClient();

  const { idempotencyKey, resetKey } = useIdempotencyKey();

  // Load latest challenge details
  const {
    data: challenge,
    isLoading: challengeLoading,
    error: challengeError,
    refetch: refetchChallenge,
  } = useQuery<MatchChallengeDetail>({
    queryKey: ["challenge-detail", challengeId],
    queryFn: () => api.getChallenge(challengeId),
    initialData: initialChallenge,
  });

  // Fetch pitches matching agreed format and within search radius
  const {
    data: pitches,
    isLoading: pitchesLoading,
    isRefetching: pitchesRefetching,
    refetch: refetchPitches,
  } = useQuery<Pitch[]>({
    queryKey: [
      "pitches-for-challenge",
      challenge?.format,
      challenge?.approximateArea.lat,
      challenge?.approximateArea.lng,
      challenge?.radiusKm,
    ],
    queryFn: () => {
      if (!challenge) return Promise.resolve([]);
      return api.getPitches({
        format: challenge.format,
        lat: challenge.approximateArea.lat,
        lng: challenge.approximateArea.lng,
        radiusKm: challenge.radiusKm,
      });
    },
    enabled: !!challenge,
  });

  // Flow state: pitch -> Game Option -> Slot -> confirm (modal open while a Slot is chosen)
  const [selectedPitch, setSelectedPitch] = useState<Pitch | null>(null);
  const [selectedOption, setSelectedOption] = useState<GameOption | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlot | null>(null);
  const [actionInProgress, setActionInProgress] = useState<"book" | null>(null);
  const [, setLastAction] = useState<"book" | null>(null);
  const [, setActionError] = useState<string | null>(null);
  const [conflictError, setConflictError] = useState<string | null>(null);

  // The native back button steps back inside the screen while a Pitch is chosen,
  // so the screen has one back button and never a second one in its content.
  // Only a back press steps back. Any other way out (a tab press, a notification) leaves the
  // screen: the selection is dropped, which stops the prevention, then the action runs.
  const [leaveAction, setLeaveAction] = useState<NavigationAction | null>(null);
  usePreventRemove(selectedPitch !== null && leaveAction === null, ({ data }) => {
    if (data.action.type === "GO_BACK" || data.action.type === "POP") {
      if (selectedOption) setSelectedOption(null);
      else setSelectedPitch(null);
      return;
    }
    setLeaveAction(data.action);
  });
  useEffect(() => {
    if (leaveAction) navigation.dispatch(leaveAction);
  }, [leaveAction, navigation]);
  const isSubmitting = actionInProgress !== null;
  const isConfirmModalOpen = !!selectedSlot;

  const handleCloseConfirm = () => {
    if (isSubmitting) return;
    setSelectedSlot(null);
    setConflictError(null);
  };

  const handleConfirmBooking = async () => {
    if (!challenge || !selectedPitch || !selectedSlot || !selectedOption) return;
    const pitch = selectedPitch;
    setConflictError(null);

    let cause: unknown;
    const outcome = await executeGuardedAction(
      "book" as const,
      { actionInProgress, setActionInProgress, setLastAction, setActionError },
      () =>
        api.createBooking(
          {
            pitchId: pitch.id,
            challengeId: challenge.id,
            gameOptionId: selectedOption.id,
            startAt: selectedSlot.startAt,
          },
          idempotencyKey,
        ),
      (e) => {
        cause = e;
      },
    );
    if (outcome.status === "BLOCKED") return;

    if (outcome.status === "COMPLETED") {
      resetKey();
      setSelectedSlot(null);
      // Leaving for the challenge: clear the chosen Pitch so the back handler lets the screen go.
      setSelectedOption(null);
      setSelectedPitch(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["challenge-bookings", challenge.id] }),
        queryClient.invalidateQueries({ queryKey: ["challenge-detail", challenge.id] }),
        queryClient.invalidateQueries({ queryKey: ["my-bookings"] }),
      ]);
      Alert.alert(
        "Booking requested",
        `Your Booking request at ${pitch.name} has been sent to the pitch owner. You will be notified once they respond.`,
        [
          {
            text: "View status",
            onPress: () => navigation.navigate("ChallengeDetail", { challengeId: challenge.id }),
          },
        ],
      );
      return;
    }

    const { recovery, message } = recoverFromBookingError(cause);
    if (recovery === "retry") {
      // Same intent: keep the idempotency key so a retry cannot double-book.
      Alert.alert("Booking failed", message);
      return;
    }
    resetKey();
    setSelectedSlot(null);
    if (recovery === "refresh-slots") {
      setConflictError(message);
      void queryClient.invalidateQueries({ queryKey: ["pitch-slots-for-challenge", pitch.id] });
    } else if (recovery === "reload-pitch") {
      setSelectedOption(null);
      setConflictError(message);
      void queryClient.invalidateQueries({ queryKey: ["pitch-detail", pitch.id] });
    } else if (recovery === "back-to-pitches") {
      setSelectedOption(null);
      setSelectedPitch(null);
      setConflictError(message);
      void refetchPitches();
    } else {
      setSelectedOption(null);
      setSelectedPitch(null);
      void queryClient.invalidateQueries({ queryKey: ["challenge-detail", challenge.id] });
      Alert.alert("Booking stopped", message, [
        {
          text: "OK",
          onPress: () => navigation.navigate("ChallengeDetail", { challengeId: challenge.id }),
        },
      ]);
    }
  };

  if (challengeLoading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primaryContainer} />
        <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 12 }}>
          Loading challenge terms...
        </Text>
      </View>
    );
  }

  if (challengeError || !challenge) {
    return (
      <View style={styles.centerContainer}>
        <Card style={styles.errorCard}>
          <Icon name="alert-triangle" size={28} color={colors.danger} />
          <Text variant="titleS" color={colors.danger}>
            Could Not Load Challenge
          </Text>
          <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center" }}>
            {challengeError instanceof Error
              ? challengeError.message
              : "Unable to retrieve challenge details."}
          </Text>
          <Button
            label="Retry"
            size="sm"
            variant="secondary"
            onPress={() => refetchChallenge()}
            style={{ marginTop: 8, width: 140 }}
          />
        </Card>
      </View>
    );
  }

  const bookingDeadlineInfo = challenge.bookingDeadline
    ? getChallengeDeadlineInfo(challenge.bookingDeadline, "booking")
    : null;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={pitchesRefetching}
            onRefresh={() => {
              void refetchChallenge();
              void refetchPitches();
            }}
            tintColor={colors.primaryContainer}
          />
        }
      >
        {/* Conditions Summary Card */}
        <Card style={styles.conditionsCard}>
          <View style={styles.conditionsHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text variant="overline" color={colors.primaryContainer}>
                ACCEPTED MATCH CONDITIONS
              </Text>
              <Text variant="titleS" color={colors.primary} style={{ marginTop: 2 }}>
                {challenge.challengerTeam.name} vs {challenge.opponentTeam.name}
              </Text>
            </View>
            <Badge
              label={formatPitchFormat(challenge.format)}
              tone="brand"
            />
          </View>

          <View style={styles.conditionRow}>
            <Icon name="clock" size={16} color={colors.primaryContainer} />
            <View style={{ flex: 1 }}>
              <Text variant="labelSm" color={colors.onSurfaceVariant}>
                AGREED WINDOW
              </Text>
              <Text variant="bodySm" color={colors.primary}>
                {formatAlgiersTimeRange(challenge.startAt, challenge.endAt)}
              </Text>
            </View>
          </View>

          <View style={styles.conditionRow}>
            <Icon name="map-pin" size={16} color={colors.primaryContainer} />
            <View style={{ flex: 1 }}>
              <Text variant="labelSm" color={colors.onSurfaceVariant}>
                LOCATION & SEARCH RADIUS
              </Text>
              <Text variant="bodySm" color={colors.primary}>
                {formatApproximateArea(challenge.approximateArea)} · within {challenge.radiusKm} km radius
              </Text>
            </View>
          </View>

          {bookingDeadlineInfo ? (
            <View style={styles.conditionRow}>
              <Icon name="alert-triangle" size={16} color={bookingDeadlineInfo.isExpired ? colors.loss : colors.primaryContainer} />
              <View style={{ flex: 1 }}>
                <Text variant="labelSm" color={colors.onSurfaceVariant}>
                  BOOKING DEADLINE
                </Text>
                <Text
                  variant="bodySm"
                  color={bookingDeadlineInfo.isExpired ? colors.loss : colors.primary}
                >
                  {bookingDeadlineInfo.timeRemainingText} ({bookingDeadlineInfo.formattedDeadline})
                </Text>
              </View>
            </View>
          ) : null}
        </Card>

        {/* Conflict Error Callout */}
        {conflictError ? (
          <Card style={styles.conflictCard}>
            <Icon name="alert-triangle" size={22} color={colors.danger} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="titleS" color={colors.danger}>
                Slot Conflict
              </Text>
              <Text variant="caption" color={colors.onSurfaceVariant}>
                {conflictError}
              </Text>
            </View>
          </Card>
        ) : null}

        {selectedPitch ? (
          <PitchSteps
            pitch={selectedPitch}
            challenge={challenge}
            option={selectedOption}
            onSelectOption={setSelectedOption}
            onSelectSlot={setSelectedSlot}
          />
        ) : (
        <>
        {/* Section Title */}
        <View style={styles.sectionHeader}>
          <Text variant="titleS" color={colors.primary}>
            AVAILABLE VENUES
          </Text>
          <Text variant="caption" color={colors.onSurfaceVariant}>
            {pitches ? `${pitches.length} venue(s) matching criteria` : "Searching pitches..."}
          </Text>
        </View>

        {/* Pitches List */}
        {pitchesLoading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color={colors.primaryContainer} />
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ marginTop: 8 }}>
              Finding available pitches in your area...
            </Text>
          </View>
        ) : !pitches || pitches.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Icon name="map-pin" size={32} color={colors.outline} />
            <Text variant="titleS" color={colors.primary} style={{ marginTop: 8 }}>
              No Matching Pitches Found
            </Text>
            <Text variant="caption" color={colors.onSurfaceVariant} style={{ textAlign: "center", marginTop: 4 }}>
              No active pitches match the agreed format ({formatPitchFormat(challenge.format)}) within {challenge.radiusKm} km of {formatApproximateArea(challenge.approximateArea)}.
            </Text>
          </Card>
        ) : (
          pitches.map((pitch) => (
            <PitchSummaryCard
              key={pitch.id}
              pitch={pitch}
              challenge={challenge}
              onPress={() => {
                setSelectedPitch(pitch);
                setSelectedOption(null);
                setConflictError(null);
              }}
            />
          ))
        )}
        </>
        )}
      </ScrollView>

      {/* Confirmation Modal */}
      {selectedPitch && selectedSlot ? (
        <Modal
          visible={isConfirmModalOpen}
          animationType="slide"
          transparent
          onRequestClose={handleCloseConfirm}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text variant="titleM" color={colors.primary}>
                  Confirm Pitch Booking
                </Text>
                <TouchableOpacity onPress={handleCloseConfirm} disabled={isSubmitting}>
                  <Icon name="x" size={20} color={colors.onSurfaceVariant} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.modalBody}>
                {conflictError ? (
                  <View style={styles.modalConflictBanner}>
                    <Icon name="alert-triangle" size={18} color={colors.danger} />
                    <Text variant="caption" color={colors.danger} style={{ flex: 1 }}>
                      {conflictError}
                    </Text>
                  </View>
                ) : null}

                {/* Matchup */}
                <Card style={styles.modalMatchupCard}>
                  <Text variant="overline" color={colors.primaryContainer}>
                    SCHEDULED TEAMS
                  </Text>
                  <Text variant="titleS" color={colors.primary} style={{ marginTop: 2 }}>
                    {challenge.challengerTeam.name} vs {challenge.opponentTeam.name}
                  </Text>
                </Card>

                {/* Pitch Details */}
                <Card style={styles.modalPitchCard}>
                  <View style={styles.modalPitchRow}>
                    <View style={{ flex: 1 }}>
                      <Text variant="titleS" color={colors.primary}>
                        {selectedPitch.name}
                      </Text>
                      <Text variant="caption" color={colors.onSurfaceVariant}>
                        {selectedPitch.address ?? selectedPitch.city}
                      </Text>
                    </View>
                    <Badge label={formatPitchSurface(selectedPitch.surface)} tone="neutral" />
                  </View>

                  <View style={styles.comparisonGrid}>
                    <View style={styles.comparisonItem}>
                      <Text variant="labelSm" color={colors.onSurfaceVariant}>
                        PITCH FORMAT
                      </Text>
                      <Text variant="bodySm" color={colors.primary}>
                        {formatPitchFormat(selectedOption?.format ?? challenge.format)} ✓
                      </Text>
                    </View>

                    <View style={styles.comparisonItem}>
                      <Text variant="labelSm" color={colors.onSurfaceVariant}>
                        DISTANCE
                      </Text>
                      <Text variant="bodySm" color={colors.primary}>
                        {selectedPitch.lat != null && selectedPitch.lng != null
                          ? `${formatDistance(
                              calculateDistanceKm(
                                challenge.approximateArea.lat,
                                challenge.approximateArea.lng,
                                selectedPitch.lat,
                                selectedPitch.lng,
                              ),
                            )} ✓`
                          : "Verified ✓"}
                      </Text>
                    </View>

                    <View style={styles.comparisonItem}>
                      <Text variant="labelSm" color={colors.onSurfaceVariant}>
                        KICKOFF TIME
                      </Text>
                      <Text variant="bodySm" color={colors.primary}>
                        {formatAlgiersTimeRange(selectedSlot.startAt, selectedSlot.endAt)}
                      </Text>
                    </View>

                    <View style={styles.comparisonItem}>
                      <Text variant="labelSm" color={colors.onSurfaceVariant}>
                        TOTAL DZD PRICE
                      </Text>
                      <Text variant="titleS" color={colors.primaryContainer}>
                        {(selectedSlot.price ?? selectedPitch.fromPrice) ? formatPitchPrice((selectedSlot.price ?? selectedPitch.fromPrice)!) : "—"}
                      </Text>
                    </View>
                  </View>
                </Card>

                {/* Important Notice */}
                <Card style={styles.modalNoticeCard}>
                  <Icon name="info" size={16} color={colors.primaryContainer} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text variant="labelSm" color={colors.primaryContainer}>
                      OFFLINE VENUE SETTLEMENT
                    </Text>
                    <Text variant="caption" color={colors.onSurfaceVariant}>
                      Payment is settled in cash directly at the venue upon arrival. The pitch owner has a deadline to confirm or decline this booking.
                    </Text>
                  </View>
                </Card>
              </ScrollView>

              <View style={styles.modalActions}>
                <Button
                  label="Cancel"
                  variant="secondary"
                  onPress={handleCloseConfirm}
                  disabled={isSubmitting}
                  style={{ flex: 1 }}
                />
                <Button
                  label={isSubmitting ? "Requesting..." : "Send Request"}
                  variant="primary"
                  loading={isSubmitting}
                  disabled={isSubmitting}
                  onPress={handleConfirmBooking}
                  icon={
                    !isSubmitting ? (
                      <Icon name="check" size={18} color={colors.onPrimary} />
                    ) : undefined
                  }
                  style={{ flex: 1.5 }}
                />
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </View>
  );
}

function PitchSummaryCard({
  pitch,
  challenge,
  onPress,
}: {
  pitch: Pitch;
  challenge: MatchChallengeDetail;
  onPress: () => void;
}) {
  const distanceKm =
    pitch.lat != null && pitch.lng != null
      ? calculateDistanceKm(
          challenge.approximateArea.lat,
          challenge.approximateArea.lng,
          pitch.lat,
          pitch.lng,
        )
      : null;

  return (
    <TouchableOpacity onPress={onPress}>
      <Card style={styles.pitchCard}>
        <View style={styles.pitchHeaderRow}>
          <View style={{ flex: 1 }}>
            <Text variant="titleS" color={colors.primary}>
              {pitch.name}
            </Text>
            <Text variant="caption" color={colors.onSurfaceVariant} numberOfLines={1}>
              {pitch.address ?? pitch.city}
            </Text>
          </View>
          {pitch.fromPrice ? (
            <Text variant="caption" color={colors.primaryContainer} style={{ fontWeight: "700" }}>
              from {formatPitchPrice(pitch.fromPrice)}
            </Text>
          ) : null}
        </View>
        <View style={styles.pitchMetaRow}>
          {distanceKm != null ? (
            <Text variant="caption" color={colors.onSurfaceVariant}>
              {formatDistance(distanceKm)} away (limit {challenge.radiusKm} km)
            </Text>
          ) : null}
          <Text variant="caption" color={colors.onSurfaceVariant}>
            {formatPitchSurface(pitch.surface)}
          </Text>
        </View>
      </Card>
    </TouchableOpacity>
  );
}

interface PitchStepsProps {
  pitch: Pitch;
  challenge: MatchChallengeDetail;
  option: GameOption | null;
  onSelectOption: (option: GameOption) => void;
  onSelectSlot: (slot: AvailableSlot) => void;
}

/** Steps 2 and 3: the pitch's Game Options in the challenge Format, then Slots for the chosen option. */
function PitchSteps({
  pitch,
  challenge,
  option,
  onSelectOption,
  onSelectSlot,
}: PitchStepsProps) {
  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["pitch-detail", pitch.id],
    queryFn: () => api.getPitch(pitch.id),
  });
  const selectable = detail
    ? selectableGameOptions(detail.gameOptions, challenge.format)
    : null;
  // A single option skips step 2.
  const onlyOption = selectable?.skipStep ? selectable.options[0] : undefined;
  const active = option ?? onlyOption ?? null;

  const { data: slots, isLoading: slotsLoading } = useQuery<AvailableSlot[]>({
    queryKey: [
      "pitch-slots-for-challenge",
      pitch.id,
      challenge.startAt,
      challenge.endAt,
      active?.id,
    ],
    queryFn: () =>
      api.getAvailableSlots(pitch.id, {
        from: challenge.startAt,
        to: challenge.endAt,
        gameOptionId: active!.id,
      }),
    enabled: !!active,
  });
  const days = slots ? groupSlotsByAlgiersDay(slots, challenge) : [];

  return (
    <Card style={styles.pitchCard}>
      <View style={styles.pitchHeaderRow}>
        <View style={{ flex: 1 }}>
          <Text variant="titleS" color={colors.primary}>
            {pitch.name}
          </Text>
          <Text variant="caption" color={colors.onSurfaceVariant} numberOfLines={1}>
            {pitch.address ?? pitch.city}
          </Text>
        </View>
      </View>

      {detailLoading ? (
        <ActivityIndicator size="small" color={colors.primaryContainer} />
      ) : !selectable || selectable.options.length === 0 ? (
        <Text variant="caption" color={colors.loss} style={{ fontStyle: "italic" }}>
          No Game Option for {formatPitchFormat(challenge.format)} at this pitch. Try another pitch.
        </Text>
      ) : !active ? (
        <View style={styles.slotsSection}>
          <Text variant="labelSm" color={colors.onSurfaceVariant}>
            CHOOSE A GAME OPTION
          </Text>
          {selectable.options.map((o) => (
            <TouchableOpacity key={o.id} style={styles.slotChip} onPress={() => onSelectOption(o)}>
              <Icon name="clock" size={14} color={colors.primaryContainer} />
              <Text variant="labelSm" color={colors.primary}>
                {formatPitchFormat(o.format)} · {o.durationMinutes} min · {formatPitchPrice(o.price)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : (
        <View style={styles.slotsSection}>
          <Text variant="labelSm" color={colors.onSurfaceVariant}>
            {formatPitchFormat(active.format)} · {active.durationMinutes} min ·{" "}
            {formatPitchPrice(active.price)}
          </Text>
          {slotsLoading ? (
            <ActivityIndicator size="small" color={colors.primaryContainer} />
          ) : days.length === 0 ? (
            <Text variant="caption" color={colors.loss} style={{ fontStyle: "italic" }}>
              No Slots open in the agreed window for this option. Try another option or pitch.
            </Text>
          ) : (
            days.map((day) => (
              <View key={day.dateStr} style={styles.slotsSection}>
                <Text variant="labelSm" color={colors.primary}>
                  {day.label}
                </Text>
                <View style={styles.slotsGrid}>
                  {day.slots.map((slot) => (
                    <TouchableOpacity
                      key={slot.startAt}
                      style={styles.slotChip}
                      onPress={() => onSelectSlot(slot)}
                    >
                      <Text variant="labelSm" color={colors.primary}>
                        {formatAlgiersTime(slot.startAt)} – {formatAlgiersTime(slot.endAt)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))
          )}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 48,
    gap: 16,
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: colors.surface,
  },
  errorCard: {
    alignItems: "center",
    padding: 24,
    gap: 8,
    width: "100%",
    maxWidth: 360,
  },
  conditionsCard: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: 12,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: "rgba(195, 244, 0, 0.2)",
  },
  conditionsHeaderRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.08)",
    paddingBottom: 8,
  },
  conditionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  conflictCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 84, 73, 0.12)",
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginTop: 4,
  },
  loadingBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 8,
  },
  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: colors.surfaceContainer,
  },
  pitchCard: {
    backgroundColor: colors.surfaceContainer,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  pitchHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  pitchMetaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(255, 255, 255, 0.06)",
    paddingBottom: 8,
  },
  slotsSection: {
    gap: 6,
  },
  slotsLoading: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 6,
  },
  slotsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  slotChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surfaceContainerHigh,
    borderWidth: 1,
    borderColor: "rgba(195, 244, 0, 0.3)",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.75)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: colors.surfaceContainer,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: "85%",
    borderTopWidth: 1,
    borderTopColor: "rgba(195, 244, 0, 0.3)",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  modalBody: {
    gap: 12,
  },
  modalConflictBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(255, 84, 73, 0.15)",
    borderColor: colors.danger,
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
  },
  modalMatchupCard: {
    backgroundColor: colors.surfaceContainerHigh,
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  modalPitchCard: {
    backgroundColor: colors.surfaceContainerHigh,
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
    gap: 10,
  },
  modalPitchRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  comparisonGrid: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.08)",
    paddingTop: 8,
    gap: 8,
  },
  comparisonItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalNoticeCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "rgba(195, 244, 0, 0.08)",
    borderColor: "rgba(195, 244, 0, 0.2)",
    borderWidth: 1,
    padding: 12,
    borderRadius: 8,
    gap: 8,
    marginBottom: 10,
  },
  modalActions: {
    flexDirection: "row",
    gap: 12,
    marginTop: 12,
  },
});
