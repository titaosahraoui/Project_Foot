import { useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { BookingDetailDto } from "@footconnect/shared";
import { BookingSheet } from "@/components/bookings/BookingSheet";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { NeedsActionPanel } from "@/components/today/NeedsActionPanel";
import { PitchBoard } from "@/components/today/PitchBoard";
import { TodayNumbers } from "@/components/today/TodayNumbers";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatAlgiersLongDate, getTodayBoundaries } from "@/lib/formatTime";
import { summarizeNeedsAction } from "@/lib/needsAction";
import { queryKeys } from "@/lib/queryKeys";
import { buildTodayBoard } from "@/lib/todayBoard";
import { summarizeToday } from "@/lib/todaySummary";
import { useNow } from "@/lib/useNow";

/** Today: the day's numbers, the Pitch board and what needs the Pitch Owner. */
export function HomeView() {
  const now = useNow();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<BookingDetailDto | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const today = getTodayBoundaries(now);

  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const pitches = pitchesQuery.data ?? [];

  // Each Pitch's Operating Hours, for its lane.
  const pitchDetails = useQueries({
    queries: pitches.map((pitch) => ({ queryKey: queryKeys.pitch(pitch.id), queryFn: () => api.getPitch(pitch.id) })),
  });

  const bookingsQuery = useQuery({
    queryKey: queryKeys.ownerTodayBookings(null, today.from, today.to),
    queryFn: () => api.getOwnerBookings({ page: 1, pageSize: 100, from: today.from, to: today.to }),
  });
  const bookings = (bookingsQuery.data?.items ?? []) as BookingDetailDto[];

  const actionQueue = useQuery({ queryKey: queryKeys.viewerActionQueue(), queryFn: () => api.getViewerActionQueue() });
  const needs = summarizeNeedsAction(actionQueue.data);

  // Requests and outcomes carry only the Booking id: load the Booking (into the panel's cache) first.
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

  const detailsLoading = pitchDetails.some((q) => q.isLoading);
  const detailsError = pitchDetails.some((q) => q.isError);
  const board = buildTodayBoard({
    dateStr: today.dateStr,
    now,
    pitches: pitches.map((pitch, i) => ({ id: pitch.id, rules: pitchDetails[i]?.data?.availabilityRules ?? [] })),
    bookings,
  });

  return (
    <OwnerShell>
      <PageHeader title="Today" context={formatAlgiersLongDate(now)} />
      <div className="flex w-full flex-col gap-6 p-4 md:p-6">
        {openError && <AreaError message={openError} actionLabel="Dismiss" onAction={() => setOpenError(null)} />}

        {pitchesQuery.isLoading ? (
          <TodaySkeleton />
        ) : pitchesQuery.isError ? (
          <AreaError message="Your Pitches could not be loaded." onAction={() => void pitchesQuery.refetch()} />
        ) : pitches.length === 0 ? (
          <Empty className="border border-border">
            <EmptyHeader>
              <EmptyTitle>Create your first Pitch</EmptyTitle>
              <EmptyDescription>Players book Pitches you create here.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Link to="/pitches/new" className={buttonVariants()}>
                New Pitch
              </Link>
            </EmptyContent>
          </Empty>
        ) : (
          <>
            {bookingsQuery.isError || actionQueue.isError ? (
              <AreaError
                message="Today's numbers could not be loaded."
                onAction={() => void Promise.all([bookingsQuery.refetch(), actionQueue.refetch()])}
              />
            ) : bookingsQuery.isLoading || actionQueue.isLoading ? (
              <NumbersSkeleton />
            ) : (
              <TodayNumbers summary={summarizeToday(bookings, now)} needs={needs} now={now} />
            )}

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
              {bookingsQuery.isError ? (
                <AreaError message="Today's Bookings could not be loaded." onAction={() => void bookingsQuery.refetch()} />
              ) : detailsError ? (
                <AreaError
                  message="Operating Hours could not be loaded."
                  onAction={() => void Promise.all(pitchDetails.filter((q) => q.isError).map((q) => q.refetch()))}
                />
              ) : bookingsQuery.isLoading || detailsLoading ? (
                <Skeleton className="h-[480px] rounded-xl" />
              ) : (
                <PitchBoard board={board} pitches={pitches} bookings={bookings} now={now} onOpen={setSelected} />
              )}

              {actionQueue.isError ? (
                <AreaError message="What needs your action could not be loaded." onAction={() => void actionQueue.refetch()} />
              ) : actionQueue.isLoading ? (
                <Skeleton className="h-64 rounded-xl" />
              ) : (
                <NeedsActionPanel needs={needs} now={now} onOpenBooking={(id) => void openBookingById(id)} />
              )}
            </div>
          </>
        )}
      </div>

      {selected && (
        <BookingSheet key={selected.id} bookingId={selected.id} initialBooking={selected} open onClose={() => setSelected(null)} />
      )}
    </OwnerShell>
  );
}

/** An area that failed to load, with Retry (or Dismiss). */
function AreaError({ message, onAction, actionLabel = "Retry" }: { message: string; onAction: () => void; actionLabel?: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
      <AlertAction>
        <Button type="button" size="sm" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      </AlertAction>
    </Alert>
  );
}

function NumbersSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-28 rounded-xl" />
      ))}
    </div>
  );
}

function TodaySkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy>
      <NumbersSkeleton />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]" aria-hidden>
        <Skeleton className="h-[480px] rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    </div>
  );
}
