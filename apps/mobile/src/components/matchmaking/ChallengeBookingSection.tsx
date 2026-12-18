import { ConfirmDialog, StatusBadge } from "@/components/screen";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import type { BookingDetailDto } from "@footconnect/shared";
import * as React from "react";
import { View } from "react-native";
import type { BookingAreaView } from "../../lib/booking-flow";
import { bookingSectionWords } from "../../lib/challenge-words";
import { formatDzd } from "../../lib/money";
import { formatWhenRange } from "../../lib/time-words";

/**
 * The Booking on an accepted challenge: its status in words, the Pitch and time once there is a
 * Booking, and the Organizer's commands. Book a Pitch or Book again is the screen's lime action.
 */
function ChallengeBookingSection({
  view,
  booking,
  bookingDeadline,
  now,
  cancelling,
  cancelError,
  onBook,
  onCancelBooking,
}: {
  view: BookingAreaView;
  booking: BookingDetailDto | null | undefined;
  bookingDeadline: string | null;
  now: Date;
  cancelling: boolean;
  cancelError?: string;
  onBook: () => void;
  onCancelBooking: () => void;
}) {
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const words = bookingSectionWords(view, { booking, bookingDeadline, now });
  const details = view.details;
  const canBook = view.actions.book || view.actions.bookAgain;

  return (
    <View className="gap-3">
      <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-lg">
        Booking
      </Text>
      <View className="flex-row">
        <StatusBadge kind={words.kind} label={words.label} />
      </View>
      <Text className="text-foreground text-base">{words.line}</Text>
      {details && (view.status === "waiting-for-owner" || view.status === "confirmed") ? (
        <View className="gap-1">
          {details.pitchName ? <Text className="font-sans-medium text-foreground text-base">{details.pitchName}</Text> : null}
          {details.address ? <Text className="text-muted-foreground text-sm">{details.address}</Text> : null}
          <Text className="text-muted-foreground text-sm tabular-nums">
            {[formatWhenRange(details.startAt, details.endAt, now), `${formatDzd(details.priceAmountMinor)}, paid at the Pitch`].join(" · ")}
          </Text>
        </View>
      ) : null}
      {canBook ? (
        <Button className="h-auto min-h-12 w-full" onPress={onBook}>
          <Text>{view.actions.bookAgain ? "Book again" : "Book a Pitch"}</Text>
        </Button>
      ) : null}
      {view.actions.cancel ? (
        <Button
          variant="outline"
          className="h-auto min-h-11 w-full"
          disabled={cancelling}
          onPress={() => setConfirmCancel(true)}
        >
          <Text>Cancel Booking</Text>
        </Button>
      ) : null}
      <View accessibilityLiveRegion="polite" collapsable={false}>
        {cancelError ? <Text className="text-destructive text-sm">{cancelError}</Text> : null}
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
        confirmLabel="Cancel Booking"
        onConfirm={onCancelBooking}
      />
    </View>
  );
}

export { ChallengeBookingSection };
