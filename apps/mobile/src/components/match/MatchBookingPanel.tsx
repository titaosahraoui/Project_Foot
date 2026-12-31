import { ApiProblem } from "@/components/auth";
import { Button, Panel } from "@/components/stadium";
import { Icon } from "@/components/ui/icon";
import type { MatchDetail } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { Banknote, CalendarClock, MapPin, Navigation, Timer } from "lucide-react-native";
import * as React from "react";
import { Text, View } from "react-native";
import { FORMAT_LABEL, PAYMENT_LABEL } from "../../lib/booking-flow";
import { matchMinutes, matchPlaceWords } from "../../lib/match-page";
import { formatDzd } from "../../lib/money";
import { formatDuration, formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

function Fact({ icon, label, value }: { icon: React.ComponentProps<typeof Icon>["as"]; label: string; value: string }) {
  return (
    <View accessible accessibilityLabel={`${label}, ${value.split(" · ").join(", ")}`} style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
      <Icon as={icon} aria-hidden color={colors.textSecondary} size={18} />
      <View style={{ flex: 1, gap: 1 }}>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 12, color: colors.textSecondary }}>{label}</Text>
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 15, lineHeight: 20, color: colors.textPrimary, fontVariant: ["tabular-nums"] }}>
          {value}
        </Text>
      </View>
    </View>
  );
}

/**
 * The match's Booking: Pitch, Slot, Game Option and Price with payment, then Directions and Cancel
 * the Booking. The Host of a tournament books its matches, with no Game Option or Price.
 */
function MatchBookingPanel({
  match,
  now,
  onDirections,
  onCancel,
  cancelling,
  cancelError,
}: {
  match: MatchDetail;
  now: Date;
  onDirections: () => void;
  /** Set only when the viewer can cancel the Booking. */
  onCancel?: () => void;
  cancelling: boolean;
  cancelError?: string;
}) {
  const terms = `${FORMAT_LABEL[match.format]} · ${formatDuration(matchMinutes(match))}`;
  return (
    <Panel title="Booking">
      <Fact icon={MapPin} label="Pitch" value={matchPlaceWords(match.pitch)} />
      <Fact icon={CalendarClock} label="Slot" value={formatWhenRange(match.startAt, match.endAt, now)} />
      <Fact icon={Timer} label={match.tournament ? "Format" : "Game Option"} value={terms} />
      {match.tournament ? null : (
        <Fact icon={Banknote} label="Price" value={`${formatDzd(match.priceAmountMinor)} · ${PAYMENT_LABEL[match.paymentStatus]}`} />
      )}
      <Button variant="outline" label="Directions" icon={Navigation} accessibilityLabel={`Directions to ${match.pitch.name}`} onPress={onDirections} />
      {onCancel ? (
        <Button variant="plain" label={cancelling ? "Cancelling…" : "Cancel the Booking"} busy={cancelling} onPress={onCancel} />
      ) : null}
      <ApiProblem title={cancelError ? "Couldn't cancel the Booking" : undefined} message={cancelError} />
    </Panel>
  );
}

export { MatchBookingPanel };
