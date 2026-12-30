import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import type { DirectBooking, DirectBookingClash } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { changedDirectBookingForm, customerLabel, directBookingStatus, hasStarted } from "@/lib/directBookings";
import { formatDzd } from "@/lib/formatMoney";
import { getFormatBadge } from "@/lib/formatPitch";
import { formatAlgiersLongDate, formatAlgiersTime } from "@/lib/formatTime";
import { durationLabel } from "@/lib/pitchForm";
import { queryKeys } from "@/lib/queryKeys";
import { useNow } from "@/lib/useNow";
import { BookingPaymentToggle } from "./BookingPaymentToggle";
import { BookingSheet } from "./BookingSheet";
import { BookingStatusBadge } from "./BookingSheetHeader";
import { DirectBookingForm } from "./DirectBookingForm";
import { useBookingCommands } from "./useBookingCommands";
import { WeeklyBookingSection } from "./WeeklyBookingSection";
import { WeeklyIcon } from "./WeeklyIcon";

type Ending = "cancel" | "did-not-come" | "stop";

/** What ending a date, or the whole group, means. None can be undone. */
function endingCopy(ending: Ending, customer: string, isWeekly: boolean): { title: string; description: string; action: string } {
  switch (ending) {
    case "cancel":
      return {
        title: `Cancel the booking for ${customer}?`,
        description: `The time is free again at once.${isWeekly ? " Only this date is cancelled. The others stay." : ""} This can't be undone.`,
        action: "Cancel booking",
      };
    case "did-not-come":
      return { title: `${customer} didn't come?`, description: "The time is free again at once. This can't be undone.", action: "Didn't come" };
    case "stop":
      return {
        title: `Stop the Weekly Booking for ${customer}?`,
        description: "Every date to come that isn't marked Paid is cancelled, and its time is free again. Past dates stay. This can't be undone.",
        action: "Stop",
      };
  }
}

interface DirectBookingSheetProps {
  id: string;
  /** Shown until the current one arrives. */
  initialBooking?: DirectBooking;
  onClose: () => void;
}

/** One Direct Booking in a panel at the right: the customer, the payment, and changing or ending it. */
export function DirectBookingSheet({ id, initialBooking, onClose }: DirectBookingSheetProps) {
  const commands = useBookingCommands();
  const [changing, setChanging] = useState(false);
  const [ending, setEnding] = useState<Ending | null>(null);
  const [clash, setClash] = useState<DirectBookingClash | null>(null);

  const query = useQuery({ queryKey: queryKeys.directBooking(id), queryFn: () => api.getDirectBooking(id) });
  const booking = query.data ?? initialBooking;
  const now = useNow(booking?.startAt);
  const pitchQuery = useQuery({
    queryKey: queryKeys.pitch(booking?.pitchId),
    queryFn: () => api.getPitch(booking!.pitchId),
    enabled: !!booking,
  });

  const { isProcessing } = commands;
  const status = booking?.status;
  const booked = status === "BOOKED";
  const endingWords = ending && booking && endingCopy(ending, customerLabel(booking), booking.weeklyBookingId !== null);

  // The button that was pressed goes away with its view, which would leave the keyboard nowhere.
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (changing) document.getElementById(`${id}-booking-date`)?.focus();
    else if (document.activeElement === document.body) title.current?.focus();
  }, [changing, status, id]);

  return (
    <Sheet open onOpenChange={(next) => !next && !isProcessing && onClose()} disablePointerDismissal={isProcessing || changing}>
      <SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:sm:max-w-[440px]">
        {!booking ? (
          <>
            <SheetHeader className="p-6 pr-12">
              <SheetTitle className="font-sans text-lg font-semibold">Direct Booking</SheetTitle>
            </SheetHeader>
            {query.isError ? (
              <Alert variant="destructive" className="mx-6 w-auto">
                <AlertDescription>This Direct Booking could not be loaded. Close this and try again.</AlertDescription>
              </Alert>
            ) : (
              <Skeleton className="mx-6 h-40 rounded-xl" />
            )}
          </>
        ) : (
          <>
            <SheetHeader className="gap-3 border-b border-border p-6 pr-12">
              <div className="flex items-center gap-2 text-info">
                <BookingStatusBadge {...directBookingStatus(booking, now)} />
                {booking.weeklyBookingId && <WeeklyIcon />}
              </div>
              <SheetTitle ref={title} tabIndex={-1} className="font-sans text-lg font-semibold outline-none">
                {customerLabel(booking)}
              </SheetTitle>
              <SheetDescription className="tabular-nums">
                {formatAlgiersLongDate(booking.startAt)}, {formatAlgiersTime(booking.startAt)} to {formatAlgiersTime(booking.endAt)}.{" "}
                {pitchQuery.data?.name ?? "Pitch"}. {booking.format ? `${getFormatBadge(booking.format)}, ` : ""}
                {durationLabel(booking.durationMinutes)}. {formatDzd(booking.priceAmountMinor)}.
              </SheetDescription>
            </SheetHeader>

            {changing && booked ? (
              <DirectBookingForm
                pitches={[]}
                booking={booking}
                initial={() => changedDirectBookingForm(booking, pitchQuery.data?.gameOptions ?? [])}
                onSaved={(message) => {
                  toast.success(message);
                  setChanging(false);
                }}
                onCancel={() => setChanging(false)}
                onLeave={onClose}
                onOpenClash={setClash}
              />
            ) : (
              <>
                <div className="flex-1 space-y-6 overflow-y-auto p-6">
                  {commands.error && (
                    <Alert variant="destructive">
                      <AlertDescription>{commands.error}</AlertDescription>
                    </Alert>
                  )}

                  {(booking.customerPhone || booking.note) && (
                    <dl className="space-y-3 text-sm">
                      {booking.customerPhone && (
                        <div>
                          <dt className="text-muted-foreground">Phone</dt>
                          <dd className="text-foreground tabular-nums select-text">{booking.customerPhone}</dd>
                        </div>
                      )}
                      {booking.note && (
                        <div>
                          <dt className="text-muted-foreground">Note</dt>
                          <dd className="break-words text-foreground">{booking.note}</dd>
                        </div>
                      )}
                    </dl>
                  )}

                  {booking.status === "DID_NOT_COME" && booking.paymentStatus === "UNPAID" && (
                    <p className="text-sm text-muted-foreground">The time is free again. The price stays owed until you mark it Waived.</p>
                  )}

                  {booking.status !== "CANCELLED" && (
                    <BookingPaymentToggle
                      value={booking.paymentStatus}
                      disabled={isProcessing}
                      onChange={(next) => void commands.updateDirectPayment(booking.id, next, booking.paymentStatus)}
                    />
                  )}

                  {booking.weeklyBookingId && <WeeklyBookingSection id={booking.weeklyBookingId} disabled={isProcessing} onStop={() => setEnding("stop")} />}
                </div>

                {booked && (
                  <SheetFooter className="flex-row flex-wrap justify-end gap-2 border-t border-border p-4">
                    <Button type="button" variant="destructive" disabled={isProcessing} onClick={() => setEnding("cancel")}>
                      Cancel booking
                    </Button>
                    {hasStarted(booking, now) && (
                      <Button type="button" variant="outline" disabled={isProcessing} onClick={() => setEnding("did-not-come")}>
                        Didn't come
                      </Button>
                    )}
                    {/* Erased details can't be typed again (docs/design.md). */}
                    {booking.customerName !== null && (
                      <Button type="button" disabled={isProcessing || pitchQuery.isLoading} onClick={() => setChanging(true)}>
                        Change
                      </Button>
                    )}
                  </SheetFooter>
                )}
              </>
            )}

            {ending && endingWords && (
              <AlertDialog open onOpenChange={(next) => !next && setEnding(null)}>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle className="font-sans">{endingWords.title}</AlertDialogTitle>
                    <AlertDialogDescription>{endingWords.description}</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>{ending === "stop" ? "Keep going" : "Keep booking"}</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => {
                        setEnding(null);
                        if (ending === "cancel") void commands.cancelDirect(booking.id);
                        else if (ending === "did-not-come") void commands.markDidNotCome(booking.id);
                        else if (booking.weeklyBookingId) void commands.stopWeekly(booking.weeklyBookingId);
                      }}
                    >
                      {endingWords.action}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}

            {clash && <ClashSheet clash={clash} onClose={() => setClash(null)} />}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** What is in the way of a Direct Booking, opened over its form so nothing typed is lost. */
export function ClashSheet({ clash, onClose }: { clash: DirectBookingClash; onClose: () => void }) {
  return clash.kind === "BOOKING" ? (
    <BookingSheet bookingId={clash.id} open onClose={onClose} />
  ) : (
    <DirectBookingSheet id={clash.id} onClose={onClose} />
  );
}
