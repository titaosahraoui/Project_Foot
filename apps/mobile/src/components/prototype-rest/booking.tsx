/**
 * PROTOTYPE (#207): the Booking flow in the Stadium direction. Throwaway.
 *
 * A "Step by step": Choose a Pitch, the Game Option and the Slot as three pushed pages, each with
 * the match strip and a step meter, the lime button docked. B "One page": the three choices on one
 * page that opens section by section. Both end in the same Booking review sheet.
 *
 * A choice is marked with a white ring, a check and the word "Chosen", never lime: lime is the
 * screen's one primary action.
 */
import type { AvailableSlot, GameOption, MatchChallengeDetail, PitchDetail } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { useNavigation, useRoute } from "@react-navigation/native";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, CircleCheck, Lock, MapPin, Wallet } from "lucide-react-native";
import * as React from "react";
import { AccessibilityInfo, ActivityIndicator, Platform, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown, ZoomIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "@/components/ui/icon";
import { useBookingChallenge, useBookingPitch, useBookingSlots } from "../booking";
import { api } from "../../lib/api";
import {
  bookingSentRoutes,
  FORMAT_LABEL,
  gameOptionsForWindow,
  groupSlotsByAlgiersDay,
  orderPitches,
  recoverFromBookingError,
  type BookingRecovery,
  type BookingRecoveryState,
} from "../../lib/booking-flow";
import { formatAlgiersTime, formatPitchSurface } from "../../lib/format-pitch";
import { calculateDistanceKm } from "../../lib/geo";
import { useIdempotencyKey } from "../../lib/idempotency";
import { formatDzd } from "../../lib/money";
import { distanceWords, radiusWords } from "../../lib/place-words";
import { queryKeys } from "../../lib/query-keys";
import { formatClock, formatDay, formatDuration } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";
import { Card, DeadlineBar, PageTopBar, Problem, StadiumPage, text, useTicker, Versus } from "../prototype-play/kit";
import { success } from "../prototype-play/haptics";
import { PressBounce } from "../prototype-shell/motion";
import { BigNumber, Eyebrow, GhostButton, LimeButton } from "../prototype-shell/parts";

// ---------------------------------------------------------------------------
// Shared parts
// ---------------------------------------------------------------------------

/** The lime button, greyed while there's nothing to act on yet. The words say why. */
export function DockButton({ label, disabledLabel, onPress, disabled }: { label: string; disabledLabel?: string; onPress: () => void; disabled?: boolean }) {
  if (!disabled) return <LimeButton label={label} onPress={onPress} />;
  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityState={{ disabled: true }}
      accessibilityLabel={`${label}. ${disabledLabel ?? ""}`}
      style={{ minHeight: 48, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.06)", borderWidth: 1, borderColor: colors.borderDefault }}
    >
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 15, color: colors.textMuted }}>{disabledLabel ?? label}</Text>
    </View>
  );
}

/** The match being booked: both crests, the kick-off and the booking deadline draining. */
function MatchStrip({ challenge, now, compact = false }: { challenge: MatchChallengeDetail; now: Date; compact?: boolean }) {
  const middle = (
    <View style={{ alignItems: "center", gap: 2 }}>
      <BigNumber value={formatClock(challenge.startAt)} size={compact ? 24 : 30} />
      <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>{formatDay(challenge.startAt, now)}</Text>
      <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, color: colors.textMuted }}>
        {FORMAT_LABEL[challenge.format]} · until {formatClock(challenge.endAt)}
      </Text>
    </View>
  );
  return (
    <Card style={{ gap: 14, padding: 14 }}>
      <Versus
        size={compact ? 34 : 44}
        home={{ id: challenge.challengerTeam.id, name: challenge.challengerTeam.name }}
        away={{ id: challenge.opponentTeam.id, name: challenge.opponentTeam.name }}
        middle={middle}
      />
      {challenge.bookingDeadline && !compact ? (
        <DeadlineBar
          label="Book by"
          deadline={challenge.bookingDeadline}
          from={challenge.respondedAt ?? challenge.createdAt}
          now={now}
          passedText="Booking deadline passed"
        />
      ) : null}
    </Card>
  );
}

const STEPS = ["Pitch", "Game Option", "Slot"] as const;

/** Three segments: done, current, to come. The words carry it, the segments only echo it. */
function StepMeter({ step }: { step: 1 | 2 | 3 }) {
  return (
    <View accessible accessibilityLabel={`Step ${step} of 3, ${STEPS[step - 1]}`} style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 6 }}>
        {STEPS.map((s, i) => (
          <View
            key={s}
            style={{
              flex: 1,
              height: 5,
              borderRadius: 3,
              backgroundColor: i + 1 < step ? colors.textSecondary : i + 1 === step ? colors.textPrimary : "rgba(255,255,255,0.08)",
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row" }}>
        {STEPS.map((s, i) => (
          <View key={s} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }}>
            {i + 1 < step ? <Icon as={Check} aria-hidden color={colors.textSecondary} size={13} /> : null}
            <Text style={{ fontFamily: i + 1 === step ? FONT.sansBold : FONT.sansMedium, fontSize: 12, color: i + 1 === step ? colors.textPrimary : colors.textMuted }}>
              {i + 1}. {s}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function ChosenTag() {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, backgroundColor: colors.textPrimary }}>
      <Icon as={Check} aria-hidden color={colors.bgBase} size={13} />
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 11, color: colors.bgBase, textTransform: "uppercase", letterSpacing: 0.6 }}>Chosen</Text>
    </View>
  );
}

type PitchRow = {
  pitch: { id: string; name: string; address: string; surface: string; lat: number; lng: number };
  detail?: PitchDetail;
  fromPriceMinor?: number;
  disabledReason?: string;
  km: number;
};

/** The Pitches in the agreed area, those with a fitting Game Option first. */
function usePitchRows(challenge: MatchChallengeDetail | undefined, windowMinutes: number) {
  const params = challenge
    ? { format: challenge.format, lat: challenge.approximateArea.lat, lng: challenge.approximateArea.lng, radiusKm: challenge.radiusKm }
    : undefined;
  const pitchesQuery = useQuery({
    queryKey: queryKeys.pitchesForChallenge(params),
    queryFn: () => api.getPitches(params!),
    enabled: !!params,
  });
  const pitches = pitchesQuery.data ?? [];
  const details = useQueries({ queries: pitches.map((p) => ({ queryKey: queryKeys.pitch(p.id), queryFn: () => api.getPitch(p.id) })) });
  const byId = new Map(details.flatMap((d) => (d.data ? [[d.data.id, d.data] as const] : [])));
  const options = new Map([...byId].map(([id, d]) => [id, d.gameOptions] as const));
  const rows: PitchRow[] =
    challenge && !details.some((d) => d.isLoading)
      ? orderPitches(pitches, options, challenge.format, windowMinutes).map((r) => ({
          ...r,
          detail: byId.get(r.pitch.id),
          disabledReason: byId.has(r.pitch.id) ? r.disabledReason : "Couldn't load its Game Options",
          km: calculateDistanceKm(challenge.approximateArea.lat, challenge.approximateArea.lng, r.pitch.lat, r.pitch.lng),
        }))
      : [];
  return {
    rows,
    loading: pitchesQuery.isLoading || details.some((d) => d.isLoading),
    error: pitchesQuery.isError,
    refresh: () => {
      void pitchesQuery.refetch();
      details.forEach((d) => void d.refetch());
    },
  };
}

/** A Pitch as a card: its name, the distance and the lowest fitting price as numbers. */
function PitchCard({ row, onPress, selected, width }: { row: PitchRow; onPress: () => void; selected?: boolean; width?: number }) {
  const off = Boolean(row.disabledReason);
  const label = [
    row.pitch.name,
    distanceWords(row.km),
    row.fromPriceMinor !== undefined ? `from ${formatDzd(row.fromPriceMinor)}` : undefined,
    formatPitchSurface(row.pitch.surface),
    selected ? "Chosen" : undefined,
    row.disabledReason,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <PressBounce
      haptic
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: off, selected }}
      disabled={off}
      onPress={onPress}
      style={{
        width,
        padding: 16,
        gap: 12,
        borderRadius: 20,
        backgroundColor: colors.surfacePanel,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.textPrimary : colors.borderDefault,
        opacity: off ? 0.55 : 1,
        shadowColor: "#000",
        shadowOpacity: 0.5,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 8 },
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 8 }}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={{ fontFamily: FONT.heading, fontSize: 22, lineHeight: 24, color: colors.textPrimary, textTransform: "uppercase" }}>
            {row.pitch.name}
          </Text>
          <Text numberOfLines={1} style={text.muted}>
            {row.pitch.address}
          </Text>
        </View>
        {selected ? <ChosenTag /> : null}
      </View>
      <View style={{ flexDirection: "row", gap: 18, alignItems: "flex-end" }}>
        <View>
          <Eyebrow>Distance</Eyebrow>
          <BigNumber value={row.km < 1 ? `${Math.round(row.km * 1000)}` : row.km.toFixed(1)} unit={row.km < 1 ? "m" : "km"} size={28} />
        </View>
        {row.fromPriceMinor !== undefined ? (
          <View>
            <Eyebrow>From</Eyebrow>
            <BigNumber value={formatDzd(row.fromPriceMinor).replace(/\s?DZD/, "")} unit="DZD" size={28} />
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Icon as={off ? Lock : MapPin} aria-hidden color={off ? colors.warning : colors.textMuted} size={14} />
        <Text style={[text.muted, off && { color: colors.warning }]} numberOfLines={2}>
          {off ? row.disabledReason : formatPitchSurface(row.pitch.surface)}
        </Text>
      </View>
    </PressBounce>
  );
}

/** A Game Option as a tile: the duration big, then the price. */
function OptionTile({ option, selected, disabledReason, onPress }: { option: GameOption; selected: boolean; disabledReason?: string; onPress: () => void }) {
  const off = Boolean(disabledReason);
  return (
    <PressBounce
      haptic
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: off }}
      accessibilityLabel={`${FORMAT_LABEL[option.format]}, ${formatDuration(option.durationMinutes)}, ${formatDzd(option.price.amountMinor)}${off ? `, ${disabledReason}` : ""}`}
      disabled={off}
      onPress={onPress}
      style={{
        flexBasis: "47%",
        flexGrow: 1,
        padding: 14,
        gap: 6,
        borderRadius: 18,
        backgroundColor: colors.surfacePanel,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.textPrimary : colors.borderDefault,
        opacity: off ? 0.5 : 1,
      }}
    >
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
        <Eyebrow>{FORMAT_LABEL[option.format]}</Eyebrow>
        {selected ? <Icon as={CircleCheck} aria-hidden color={colors.textPrimary} size={18} /> : null}
      </View>
      <BigNumber value={String(option.durationMinutes)} unit="min" size={38} />
      <Text style={{ fontFamily: FONT.sansBold, fontSize: 16, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>{formatDzd(option.price.amountMinor)}</Text>
      {off ? <Text style={[text.muted, { color: colors.warning }]}>{disabledReason}</Text> : null}
    </PressBounce>
  );
}

/** The open Slots by Algiers day, each time big on its tile. */
function SlotGrid({ challenge, slots, selected, onSelect, now }: { challenge: MatchChallengeDetail; slots: readonly AvailableSlot[]; selected?: string; onSelect: (s: AvailableSlot) => void; now: Date }) {
  const days = groupSlotsByAlgiersDay(slots, challenge, now);
  if (days.length === 0) {
    return (
      <Card>
        <Text style={text.strong}>No Slot in your window</Text>
        <Text style={text.body}>This Pitch has no open Slot in the agreed window. Choose another Game Option or Pitch.</Text>
      </Card>
    );
  }
  return (
    <View style={{ gap: 16 }}>
      {days.map((day) => (
        <View key={day.dateStr} style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 18, color: colors.textSecondary, textTransform: "uppercase" }}>
            {day.label}
          </Text>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {day.slots.map((s) => {
              const on = s.startAt === selected;
              return (
                <PressBounce
                  key={s.startAt}
                  haptic
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${day.label}, ${formatAlgiersTime(s.startAt)} to ${formatAlgiersTime(s.endAt)}, ${formatDzd(s.price.amountMinor)}`}
                  onPress={() => onSelect(s)}
                  style={{
                    width: "31.5%",
                    paddingVertical: 12,
                    alignItems: "center",
                    gap: 2,
                    borderRadius: 14,
                    backgroundColor: on ? colors.textPrimary : colors.surfacePanel,
                    borderWidth: 1,
                    borderColor: on ? colors.textPrimary : colors.borderDefault,
                  }}
                >
                  <BigNumber value={formatAlgiersTime(s.startAt)} size={24} color={on ? colors.bgBase : colors.textPrimary} />
                  <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, color: on ? colors.bgBase : colors.textMuted }}>
                    {on ? "Chosen" : `to ${formatAlgiersTime(s.endAt)}`}
                  </Text>
                </PressBounce>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

function Loading() {
  return (
    <View style={{ paddingVertical: 40, alignItems: "center" }}>
      <ActivityIndicator color={colors.brand} />
    </View>
  );
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <Card style={{ gap: 10 }}>
      <Problem title="Couldn't load this step" detail="Check your connection and try again." />
      <GhostButton label="Try again" onPress={onRetry} />
    </Card>
  );
}

function NoPitch({ challenge }: { challenge: MatchChallengeDetail }) {
  return (
    <Card style={{ gap: 4 }}>
      <Text style={text.strong}>No Pitch in the agreed area</Text>
      <Text style={text.body}>
        No Pitch takes {FORMAT_LABEL[challenge.format]} {radiusWords(challenge.radiusKm).toLowerCase()} of the agreed area. Check again later.
      </Text>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// A: Step by step
// ---------------------------------------------------------------------------

export function BookPitchA() {
  const nav = useNavigation<any>();
  const { challengeId, challenge: initial } = useRoute<any>().params as { challengeId: string; challenge?: MatchChallengeDetail };
  const now = useTicker();
  const { challenge, windowMinutes, query } = useBookingChallenge(challengeId, initial);
  const p = usePitchRows(challenge, windowMinutes);

  const choose = (row: PitchRow) => {
    if (!challenge) return;
    const fit = gameOptionsForWindow(row.detail?.gameOptions ?? [], challenge.format, windowMinutes);
    if (fit.skipStep) nav.navigate("ChooseSlot", { challengeId, pitchId: row.pitch.id, gameOptionId: fit.fitting[0]!.id });
    else nav.navigate("ChooseGameOption", { challengeId, pitchId: row.pitch.id });
  };

  return (
    <StadiumPage topBar={<PageTopBar title="Book a Pitch" subtitle="Step 1 of 3 · Choose a Pitch" />}>
      {challenge ? <MatchStrip challenge={challenge} now={now} /> : null}
      <StepMeter step={1} />
      <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
        <Text accessibilityRole="header" style={text.section}>Choose a Pitch</Text>
        {p.rows.length ? <Text style={text.muted}>{p.rows.filter((r) => !r.disabledReason).length} fit your window</Text> : null}
      </View>
      {query.isLoading || p.loading ? (
        <Loading />
      ) : query.isError || p.error || !challenge ? (
        <LoadFailed onRetry={() => { void query.refetch(); p.refresh(); }} />
      ) : p.rows.length === 0 ? (
        <NoPitch challenge={challenge} />
      ) : (
        p.rows.map((row, i) => (
          <Animated.View key={row.pitch.id} entering={FadeInDown.delay(i * 60).springify().damping(16)}>
            <PitchCard row={row} onPress={() => choose(row)} />
          </Animated.View>
        ))
      )}
    </StadiumPage>
  );
}

export function BookOptionA() {
  const nav = useNavigation<any>();
  const { challengeId, pitchId } = useRoute<any>().params as { challengeId: string; pitchId: string };
  const now = useTicker();
  const { challenge, windowMinutes } = useBookingChallenge(challengeId);
  const pitchQuery = useBookingPitch(pitchId);
  const [chosen, setChosen] = React.useState<string>();
  const pitch = pitchQuery.data;
  const fit = challenge && pitch ? gameOptionsForWindow(pitch.gameOptions, challenge.format, windowMinutes) : undefined;
  const selected = fit?.fitting.some((o) => o.id === chosen) ? chosen : undefined;

  return (
    <StadiumPage
      topBar={<PageTopBar title="Book a Pitch" subtitle={`Step 2 of 3 · ${pitch?.name ?? "Game Option"}`} />}
      dock={
        <DockButton
          label="Continue"
          disabledLabel="Choose a Game Option"
          disabled={!selected}
          onPress={() => selected && nav.navigate("ChooseSlot", { challengeId, pitchId, gameOptionId: selected })}
        />
      }
    >
      {challenge ? <MatchStrip challenge={challenge} now={now} compact /> : null}
      <StepMeter step={2} />
      <Text accessibilityRole="header" style={text.section}>Choose a Game Option</Text>
      {pitch ? <Text style={text.body}>{`${pitch.name} · ${pitch.address}`}</Text> : null}
      {pitchQuery.isLoading ? (
        <Loading />
      ) : !fit ? (
        <LoadFailed onRetry={() => void pitchQuery.refetch()} />
      ) : (
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {fit.fitting.map((o) => (
            <OptionTile key={o.id} option={o} selected={o.id === selected} onPress={() => setChosen(o.id)} />
          ))}
          {fit.tooLong.map(({ option, reason }) => (
            <OptionTile key={option.id} option={option} selected={false} disabledReason={reason} onPress={() => undefined} />
          ))}
        </View>
      )}
    </StadiumPage>
  );
}

export function BookSlotA() {
  const nav = useNavigation<any>();
  const { challengeId, pitchId, gameOptionId } = useRoute<any>().params as { challengeId: string; pitchId: string; gameOptionId: string };
  const now = useTicker(30_000);
  const { challenge } = useBookingChallenge(challengeId);
  const pitchQuery = useBookingPitch(pitchId);
  const slotsQuery = useBookingSlots(pitchId, gameOptionId, challenge);
  const [chosen, setChosen] = React.useState<AvailableSlot>();
  const option = pitchQuery.data?.gameOptions.find((o) => o.id === gameOptionId);
  const stillOpen = chosen && slotsQuery.data?.some((s) => s.startAt === chosen.startAt) ? chosen : undefined;

  return (
    <StadiumPage
      topBar={<PageTopBar title="Book a Pitch" subtitle={`Step 3 of 3 · ${pitchQuery.data?.name ?? "Slot"}`} />}
      dock={
        <DockButton
          label={stillOpen ? `Review Booking · ${formatAlgiersTime(stillOpen.startAt)}` : "Review Booking"}
          disabledLabel="Choose a Slot"
          disabled={!stillOpen}
          onPress={() => stillOpen && nav.navigate("BookingReview", { challengeId, pitchId, gameOptionId, slotStartAt: stillOpen.startAt })}
        />
      }
    >
      {challenge ? <MatchStrip challenge={challenge} now={now} compact /> : null}
      <StepMeter step={3} />
      <Text accessibilityRole="header" style={text.section}>Choose a Slot</Text>
      {option ? (
        <Text style={text.body}>
          {FORMAT_LABEL[option.format]} · {formatDuration(option.durationMinutes)} · {formatDzd(option.price.amountMinor)}
        </Text>
      ) : null}
      {slotsQuery.isLoading || !challenge ? (
        slotsQuery.isError ? <LoadFailed onRetry={() => void slotsQuery.refetch()} /> : <Loading />
      ) : slotsQuery.isError ? (
        <LoadFailed onRetry={() => void slotsQuery.refetch()} />
      ) : (
        <SlotGrid challenge={challenge} slots={slotsQuery.data ?? []} selected={stillOpen?.startAt} onSelect={setChosen} now={now} />
      )}
    </StadiumPage>
  );
}

// ---------------------------------------------------------------------------
// B: One page
// ---------------------------------------------------------------------------

function Section({ n, title, locked, lockedText, children, trailing }: { n: number; title: string; locked?: boolean; lockedText?: string; children?: React.ReactNode; trailing?: React.ReactNode }) {
  return (
    <View style={{ gap: 10, opacity: locked ? 0.5 : 1 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: locked ? colors.borderStrong : colors.textPrimary }}>
          <Text style={{ fontFamily: FONT.heading, fontSize: 16, color: colors.textPrimary }}>{n}</Text>
        </View>
        <Text accessibilityRole="header" style={[text.section, { flex: 1 }]}>{title}</Text>
        {trailing}
      </View>
      {locked ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingLeft: 38 }}>
          <Icon as={Lock} aria-hidden color={colors.textMuted} size={14} />
          <Text style={text.muted}>{lockedText}</Text>
        </View>
      ) : (
        children
      )}
    </View>
  );
}

export function BookOnePageB() {
  const nav = useNavigation<any>();
  const { challengeId, challenge: initial } = useRoute<any>().params as { challengeId: string; challenge?: MatchChallengeDetail };
  const now = useTicker(30_000);
  const { challenge, windowMinutes, query } = useBookingChallenge(challengeId, initial);
  const p = usePitchRows(challenge, windowMinutes);
  const [pitchId, setPitchId] = React.useState<string>();
  const [optionId, setOptionId] = React.useState<string>();
  const [slot, setSlot] = React.useState<AvailableSlot>();

  const row = p.rows.find((r) => r.pitch.id === pitchId);
  const fit = challenge && row?.detail ? gameOptionsForWindow(row.detail.gameOptions, challenge.format, windowMinutes) : undefined;
  // One fitting Game Option is chosen for you, as A skips its step.
  const option = fit?.fitting.find((o) => o.id === optionId) ?? (fit?.skipStep ? fit.fitting[0] : undefined);
  const slotsQuery = useBookingSlots(pitchId ?? "", option?.id ?? "", option && challenge ? challenge : undefined);
  const chosenSlot = slot && slotsQuery.data?.some((s) => s.startAt === slot.startAt) ? slot : undefined;

  const pickPitch = (r: PitchRow) => {
    setPitchId(r.pitch.id);
    setOptionId(undefined);
    setSlot(undefined);
  };

  return (
    <StadiumPage
      topBar={<PageTopBar title="Book a Pitch" subtitle={challenge ? `${challenge.challengerTeam.name} v ${challenge.opponentTeam.name}` : undefined} />}
      dock={
        <DockButton
          label={chosenSlot ? `Review Booking · ${formatAlgiersTime(chosenSlot.startAt)}` : "Review Booking"}
          disabledLabel={!row ? "Choose a Pitch" : !option ? "Choose a Game Option" : "Choose a Slot"}
          disabled={!chosenSlot || !option || !pitchId}
          onPress={() =>
            chosenSlot && option && pitchId && nav.navigate("BookingReview", { challengeId, pitchId, gameOptionId: option.id, slotStartAt: chosenSlot.startAt })
          }
        />
      }
    >
      {challenge ? <MatchStrip challenge={challenge} now={now} /> : null}

      <Section n={1} title="Pitch" trailing={p.rows.length ? <Text style={text.muted}>{p.rows.filter((r) => !r.disabledReason).length} fit</Text> : null}>
        {query.isLoading || p.loading ? (
          <Loading />
        ) : p.error || !challenge ? (
          <LoadFailed onRetry={p.refresh} />
        ) : p.rows.length === 0 ? (
          <NoPitch challenge={challenge} />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingRight: 16 }} style={{ marginHorizontal: -16 }}>
            <View style={{ width: 4 }} />
            {p.rows.map((r) => (
              <PitchCard key={r.pitch.id} row={r} width={250} selected={r.pitch.id === pitchId} onPress={() => pickPitch(r)} />
            ))}
          </ScrollView>
        )}
      </Section>

      <Section n={2} title="Game Option" locked={!row} lockedText="Choose a Pitch first">
        {fit ? (
          <Animated.View entering={FadeInDown.springify().damping(16)} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {fit.fitting.map((o) => (
              <OptionTile key={o.id} option={o} selected={o.id === option?.id} onPress={() => { setOptionId(o.id); setSlot(undefined); }} />
            ))}
            {fit.tooLong.map(({ option: o, reason }) => (
              <OptionTile key={o.id} option={o} selected={false} disabledReason={reason} onPress={() => undefined} />
            ))}
          </Animated.View>
        ) : null}
      </Section>

      <Section n={3} title="Slot" locked={!option} lockedText={row ? "Choose a Game Option first" : "Choose a Pitch and a Game Option first"}>
        {option && challenge ? (
          slotsQuery.isLoading ? (
            <Loading />
          ) : slotsQuery.isError ? (
            <LoadFailed onRetry={() => void slotsQuery.refetch()} />
          ) : (
            <Animated.View entering={FadeInDown.springify().damping(16)}>
              <SlotGrid challenge={challenge} slots={slotsQuery.data ?? []} selected={chosenSlot?.startAt} onSelect={setSlot} now={now} />
            </Animated.View>
          )
        ) : null}
      </Section>
    </StadiumPage>
  );
}

// ---------------------------------------------------------------------------
// The Booking review sheet (A and B)
// ---------------------------------------------------------------------------

const NEXT_STEP: Record<Exclude<BookingRecovery, "retry">, string> = {
  "refresh-slots": "Choose another Slot",
  "reload-pitch": "Choose another Game Option",
  "back-to-pitches": "Choose another Pitch",
  "back-to-challenge": "Back to the challenge",
};

function ReviewLine({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>["as"]; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value}`} style={{ flexDirection: "row", gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.borderDefault }}>
      <Icon as={icon} aria-hidden color={colors.textMuted} size={18} />
      <View style={{ flex: 1, gap: 1 }}>
        <Eyebrow>{label}</Eyebrow>
        <Text style={text.strong}>{value}</Text>
      </View>
    </View>
  );
}

export function BookingReviewSheet() {
  const nav = useNavigation<any>();
  const { challengeId, pitchId, gameOptionId, slotStartAt } = useRoute<any>().params as {
    challengeId: string;
    pitchId: string;
    gameOptionId: string;
    slotStartAt: string;
  };
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { idempotencyKey, resetKey } = useIdempotencyKey();
  const [failure, setFailure] = React.useState<BookingRecoveryState>();
  const [sent, setSent] = React.useState(false);
  const now = new Date();
  const { challenge } = useBookingChallenge(challengeId);
  const pitchQuery = useBookingPitch(pitchId);
  const slotsQuery = useBookingSlots(pitchId, gameOptionId, challenge);
  const pitch = pitchQuery.data;
  const option = pitch?.gameOptions.find((o) => o.id === gameOptionId);
  const slot = slotsQuery.data?.find((s) => s.startAt === slotStartAt);

  const leave = () => {
    const routes = bookingSentRoutes(nav.getState().routes, challengeId);
    nav.reset({ index: routes.length - 1, routes });
  };

  const send = useMutation({
    mutationFn: () => api.createBooking({ pitchId, challengeId, gameOptionId, startAt: slotStartAt }, idempotencyKey),
    onSuccess: async () => {
      resetKey();
      success();
      setSent(true);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.challenge(challengeId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.challengeBookings(challengeId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.actionQueue }),
        queryClient.invalidateQueries({ queryKey: queryKeys.myBookings }),
      ]);
      // The moment stays up long enough to read, then the challenge's page shows the new state.
      setTimeout(leave, 1300);
    },
    onError: (err) => {
      const state = recoverFromBookingError(err);
      if (state.recovery !== "retry") resetKey();
      if (state.recovery === "refresh-slots") void queryClient.invalidateQueries({ queryKey: queryKeys.pitchSlots(pitchId) });
      if (state.recovery === "reload-pitch") void queryClient.invalidateQueries({ queryKey: queryKeys.pitch(pitchId) });
      setFailure(state);
      if (Platform.OS === "ios") AccessibilityInfo.announceForAccessibilityWithOptions(state.message, { queue: true });
    },
  });

  const moveOn = (r: Exclude<BookingRecovery, "retry">) => {
    if (r === "refresh-slots") nav.goBack();
    else if (r === "reload-pitch") nav.popTo("ChooseGameOption", { challengeId, pitchId });
    else if (r === "back-to-pitches") nav.popTo("ChoosePitch", { challengeId });
    else leave();
  };

  const pad = { paddingHorizontal: 20, paddingTop: 22, paddingBottom: Math.max(insets.bottom, 16) + 8, gap: 16 };

  if (sent) {
    return (
      <View style={[pad, { alignItems: "center", paddingVertical: 40 }]} accessibilityLiveRegion="polite">
        <Animated.View entering={ZoomIn.springify().damping(10)}>
          <Icon as={CircleCheck} aria-hidden color={colors.success} size={64} />
        </Animated.View>
        <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 30, color: colors.textPrimary, textTransform: "uppercase" }}>
          Request sent
        </Text>
        <Text style={[text.body, { textAlign: "center" }]}>{pitch?.name ?? "The Pitch Owner"} confirms or declines. You'll get a notification.</Text>
      </View>
    );
  }

  if (!challenge || !pitch || !option || !slot) {
    const loading = pitchQuery.isLoading || slotsQuery.isLoading || !challenge;
    return (
      <View style={pad}>
        {loading ? (
          <Loading />
        ) : (
          <>
            <Text style={text.strong}>That Slot is no longer open</Text>
            <Text style={text.body}>Someone took it, or the Pitch changed it.</Text>
            <LimeButton label="Choose another Slot" onPress={() => nav.goBack()} />
          </>
        )}
      </View>
    );
  }

  const failed = failure && !send.isPending ? failure : undefined;
  const nextStep = failed && failed.recovery !== "retry" ? failed.recovery : undefined;

  return (
    <View style={pad}>
      <Text accessibilityRole="header" style={{ fontFamily: FONT.heading, fontSize: 26, color: colors.textPrimary, textTransform: "uppercase" }}>
        Review your Booking
      </Text>
      <Versus
        size={36}
        home={{ id: challenge.challengerTeam.id, name: challenge.challengerTeam.name }}
        away={{ id: challenge.opponentTeam.id, name: challenge.opponentTeam.name }}
        middle={
          <View style={{ alignItems: "center" }}>
            <BigNumber value={formatAlgiersTime(slot.startAt)} size={34} />
            <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 12, color: colors.textSecondary }}>{formatDay(slot.startAt, now)}</Text>
            <Text style={{ fontFamily: FONT.sansMedium, fontSize: 11.5, color: colors.textMuted }}>to {formatAlgiersTime(slot.endAt)}</Text>
          </View>
        }
      />
      <View accessible accessibilityLabel={`Price, ${formatDzd(slot.price.amountMinor)}, you pay at the Pitch`} style={{ flexDirection: "row", alignItems: "flex-end", justifyContent: "space-between" }}>
        <View>
          <Eyebrow>Price</Eyebrow>
          <BigNumber value={formatDzd(slot.price.amountMinor).replace(/\s?DZD/, "")} unit="DZD" size={40} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 6 }}>
          <Icon as={Wallet} aria-hidden color={colors.textSecondary} size={16} />
          <Text style={text.muted}>Pay at the Pitch</Text>
        </View>
      </View>
      <View>
        <ReviewLine icon={MapPin} label="Pitch" value={`${pitch.name} · ${pitch.address}`} />
        <ReviewLine icon={CircleCheck} label="Game Option" value={`${FORMAT_LABEL[option.format]} · ${formatDuration(option.durationMinutes)}`} />
      </View>
      <Problem title={failed ? "Couldn't send the Booking request" : null} detail={failed?.message} />
      <Text style={text.muted}>The Pitch Owner confirms or declines, and you get a notification.</Text>
      {nextStep ? (
        <LimeButton label={NEXT_STEP[nextStep]} onPress={() => moveOn(nextStep)} />
      ) : (
        <LimeButton label={send.isPending ? "Sending…" : "Send Booking request"} onPress={() => !send.isPending && send.mutate()} />
      )}
      <GhostButton label="Not now" onPress={() => nav.goBack()} />
    </View>
  );
}
