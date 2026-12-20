import { ConfirmDialog } from "@/components/screen";
import { Button, CountdownBar, Panel } from "@/components/stadium";
import { KindChip } from "./KindChip";
import type { BookingDetailDto } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import * as React from "react";
import { Text, View } from "react-native";
import type { BookingAreaView } from "../../lib/booking-flow";
import { bookingSectionWords } from "../../lib/challenge-words";
import { deadlineCountdown } from "../../lib/countdown";
import { formatDzd } from "../../lib/money";
import { formatWhen, formatWhenRange } from "../../lib/time-words";
import { FONT } from "../../theme/font-names";

/**
 * The Booking on an accepted challenge: its status chip and line, a bar counting down to the
 * booking deadline while a Pitch is still to be booked, the Pitch Owner's answer window, and
 * Cancel the Booking. Book a Pitch and Book again are docked by the page, not drawn here.
 */
function ChallengeBookingPanel({
  view,
  booking,
  bookingDeadline,
  acceptedAt,
  now,
  cancelling,
  cancelError,
  onCancelBooking,
}: {
  view: BookingAreaView;
  booking: BookingDetailDto | null | undefined;
  bookingDeadline: string | null;
  /** When the challenge was accepted: where the booking countdown starts. */
  acceptedAt: string;
  now: Date;
  cancelling: boolean;
  cancelError?: string;
  onCancelBooking: () => void;
}) {
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const words = bookingSectionWords(view, { booking, bookingDeadline, now });
  const details = view.details;
  const live = view.status === "waiting-for-owner" || view.status === "confirmed";
  const toBook = !live && bookingDeadline !== null && Date.parse(bookingDeadline) > now.getTime() && view.status !== "deadline-passed";
  const countdown = toBook && bookingDeadline ? deadlineCountdown({ fromIso: acceptedAt, deadlineIso: bookingDeadline, now }) : null;
  const booker = view.actions.book || view.actions.bookAgain ? "You have" : "The Organizer has";

  return (
    <Panel title="Booking">
      <View style={{ gap: 8 }}>
        <KindChip kind={words.kind} word={words.label} />
        <Text style={{ fontFamily: FONT.sans, fontSize: 15, lineHeight: 21, color: colors.textPrimary }}>{words.line}</Text>
      </View>
      {countdown?.left ? (
        <CountdownBar remainingMs={countdown.remainingMs} totalMs={countdown.totalMs} label={`${booker} ${countdown.left} left to book a Pitch`} />
      ) : null}
      {details && live ? (
        <View
          accessible
          accessibilityLabel={[
            details.pitchName,
            details.address,
            formatWhenRange(details.startAt, details.endAt, now),
            `${formatDzd(details.priceAmountMinor)}, paid at the Pitch`,
          ]
            .filter(Boolean)
            .join(", ")}
          style={{ gap: 3 }}
        >
          {details.pitchName ? <Text style={{ fontFamily: FONT.sansSemibold, fontSize: 16, color: colors.textPrimary }}>{details.pitchName}</Text> : null}
          {details.address ? <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.textSecondary }}>{details.address}</Text> : null}
          <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
            {[formatWhenRange(details.startAt, details.endAt, now), `${formatDzd(details.priceAmountMinor)}, paid at the Pitch`].join(" · ")}
          </Text>
        </View>
      ) : null}
      {view.status === "waiting-for-owner" && booking ? (
        <Text style={{ fontFamily: FONT.sansMedium, fontSize: 14, color: colors.textSecondary }}>
          {`The Pitch Owner answers by ${formatWhen(booking.ownerResponseDeadline, now)}.`}
        </Text>
      ) : null}
      {view.actions.cancel ? (
        <Button variant="outline" label="Cancel the Booking" busy={cancelling} onPress={() => setConfirmCancel(true)} />
      ) : null}
      <View accessibilityLiveRegion="polite" collapsable={false}>
        {cancelError ? <Text style={{ fontFamily: FONT.sans, fontSize: 14, color: colors.loss }}>{cancelError}</Text> : null}
      </View>
      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title="Cancel this Booking?"
        description={
          view.actions.lateCancellationWarning
            ? "Cancelling now counts as a late cancellation and lowers your Team's reliability."
            : "The Pitch Owner sees that the Booking is cancelled."
        }
        confirmLabel="Cancel the Booking"
        onConfirm={onCancelBooking}
      />
    </Panel>
  );
}

export { ChallengeBookingPanel };
