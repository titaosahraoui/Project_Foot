import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BookingDetailDto } from "@footconnect/shared";
import { BookingDetailModal } from "@/components/bookings/BookingDetailModal";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { NeedsActionStrip } from "@/components/today/NeedsActionStrip";
import { TodayTimeline } from "@/components/today/TodayTimeline";
import { api } from "@/lib/api";
import { formatAlgiersLongDate, getTodayBoundaries } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { useNow } from "@/lib/useNow";

/** Today: what needs the Pitch Owner's action, then today's Bookings in Algiers time. */
export function HomeView() {
  const now = useNow();
  const queryClient = useQueryClient();
  const [selectedPitchId, setSelectedPitchId] = useState<string | null>(null);
  const [selected, setSelected] = useState<BookingDetailDto | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const today = getTodayBoundaries();

  const { data: pitches } = useQuery({
    queryKey: queryKeys.myPitches(),
    queryFn: () => api.getMyPitches(),
  });

  const { data: actionQueue, isLoading: actionQueueLoading } = useQuery({
    queryKey: queryKeys.viewerActionQueue(),
    queryFn: () => api.getViewerActionQueue(),
  });

  // "Report Outcome →" only has the Booking id: load the Booking (into the modal's cache) first.
  async function openBookingById(bookingId: string) {
    setOpenError(null);
    try {
      const booking = await queryClient.fetchQuery({
        queryKey: queryKeys.bookingDetail(bookingId),
        queryFn: () => api.getBooking(bookingId),
      });
      setSelected(booking);
    } catch (err) {
      setOpenError(err instanceof Error ? err.message : "This Booking could not be loaded.");
    }
  }

  return (
    <OwnerShell>
      <PageHeader title="Today" context={formatAlgiersLongDate(now)} />
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-8">
        {openError && (
          <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
            {openError}
          </div>
        )}
        <NeedsActionStrip actionQueue={actionQueue} isLoading={actionQueueLoading} onReportOutcome={(id) => void openBookingById(id)} />
        <TodayTimeline
          today={today}
          pitches={pitches ?? []}
          selectedPitchId={selectedPitchId}
          onSelectPitch={setSelectedPitchId}
          onOpenBooking={setSelected}
          hasPendingActions={(actionQueue?.items.length ?? 0) > 0}
        />
      </div>

      {selected && (
        <BookingDetailModal key={selected.id} bookingId={selected.id} initialBooking={selected} open onClose={() => setSelected(null)} />
      )}
    </OwnerShell>
  );
}
