import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { InsightsBooking, InsightsQuery } from "@footconnect/shared";
import { BookingSheet } from "@/components/bookings/BookingSheet";
import { DirectBookingSheet } from "@/components/bookings/DirectBookingSheet";
import { AreaError } from "@/components/layout/AreaError";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { getAllInsightsBookings } from "@/lib/bookingQueries";
import { customerLabel } from "@/lib/directBookings";
import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { INSIGHTS_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";

/** How many show before Show all. */
const FIRST_SHOWN = 8;

const HEADING_ID = "unpaid-heading";

/** Goes to the list, from the Unpaid number. */
export function showUnpaidBookings() {
  const heading = document.getElementById(HEADING_ID);
  heading?.scrollIntoView({ block: "start" });
  heading?.focus({ preventScroll: true });
}

/** The Bookings behind the Unpaid number, the latest first. Each opens the panel Today opens, where the owner marks the payment. */
export function UnpaidBookings({ query }: { query: InsightsQuery }) {
  const queryClient = useQueryClient();
  const [showAll, setShowAll] = useState(false);
  // Kept here, not in the row: marking it paid takes the row away while its panel is open.
  const [opened, setOpened] = useState<InsightsBooking | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const unpaidQuery = useQuery({
    queryKey: queryKeys.insightsUnpaid(query),
    queryFn: () => getAllInsightsBookings({ ...query, unpaid: true }),
    refetchInterval: INSIGHTS_REFRESH_MS,
  });
  const unpaid = unpaidQuery.data && [...unpaidQuery.data].reverse();

  async function open(booking: InsightsBooking) {
    setOpenError(null);
    // The Direct Booking panel says so itself when it can't load. The other one needs its Booking first.
    if (booking.source === "FOOTCONNECT") {
      try {
        await queryClient.fetchQuery({ queryKey: queryKeys.bookingDetail(booking.id), queryFn: () => api.getBooking(booking.id) });
      } catch (err) {
        setOpenError(err instanceof Error ? err.message : "This Booking could not be loaded.");
        return;
      }
    }
    setOpened(booking);
  }
  function close() {
    // Once paid, its row is gone, which would leave the keyboard nowhere.
    if (!unpaid?.some((b) => b.id === opened?.id)) {
      requestAnimationFrame(() => document.getElementById(HEADING_ID)?.focus({ preventScroll: true }));
    }
    setOpened(null);
  }

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-2 rounded-xl border border-border bg-card p-4 text-sm">
      <h2 id={HEADING_ID} tabIndex={-1} className="scroll-mt-24 text-base font-semibold text-foreground outline-none">
        Unpaid
      </h2>
      {openError && <AreaError message={openError} actionLabel="Dismiss" onAction={() => setOpenError(null)} />}
      {unpaidQuery.isError && (
        <AreaError
          message={unpaid ? "The latest unpaid Bookings could not be loaded. These may be out of date." : "The unpaid Bookings could not be loaded."}
          onAction={() => void unpaidQuery.refetch()}
        />
      )}
      {!unpaid ? (
        !unpaidQuery.isError && <Skeleton className="h-40 rounded-lg" />
      ) : unpaid.length === 0 ? (
        <p className="text-muted-foreground">Every Booking that is over is paid or waived.</p>
      ) : (
        <ul className="-mx-2 divide-y divide-border">
          {(showAll ? unpaid : unpaid.slice(0, FIRST_SHOWN)).map((booking) => (
            <li key={booking.id}>
              <Button
                type="button"
                variant="ghost"
                className="h-auto w-full items-start justify-between gap-3 px-2 py-2 text-left whitespace-normal"
                onClick={() => void open(booking)}
              >
                <span className="min-w-0">
                  <span className="block break-words text-foreground">{booking.teamNames?.join(" v ") ?? customerLabel(booking)}</span>
                  <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                    {formatAlgiersDateTime(booking.startAt)}, {booking.pitchName}
                    {booking.status === "DID_NOT_COME" && ", didn't come"}
                  </span>
                </span>
                <span className="shrink-0 tabular-nums">{formatDzd(booking.priceAmountMinor)}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {unpaid && unpaid.length > FIRST_SHOWN && (
        <Button type="button" size="sm" variant="outline" className="self-start" onClick={() => setShowAll(!showAll)}>
          {showAll ? "Show fewer" : `Show all ${unpaid.length}`}
        </Button>
      )}

      {opened?.source === "DIRECT" && <DirectBookingSheet key={opened.id} id={opened.id} onClose={close} />}
      {opened?.source === "FOOTCONNECT" && <BookingSheet key={opened.id} bookingId={opened.id} open onClose={close} />}
    </section>
  );
}
