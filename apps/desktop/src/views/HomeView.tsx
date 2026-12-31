import { useState } from "react";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { BookingDetailDto } from "@footconnect/shared";
import { NewBookingButton, useBookingPanels } from "@/components/bookings/BookingPanels";
import { BookingSheet } from "@/components/bookings/BookingSheet";
import { AreaError } from "@/components/layout/AreaError";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { EndingWeeklyBookings } from "@/components/today/EndingWeeklyBookings";
import { NeedsActionPanel } from "@/components/today/NeedsActionPanel";
import { PitchBoard } from "@/components/today/PitchBoard";
import { TodayNumbers } from "@/components/today/TodayNumbers";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { getAllDirectBookings } from "@/lib/bookingQueries";
import { formatAlgiersLongDate } from "@/lib/formatTime";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";
import { ordinaryBookings } from "@/lib/tournamentMatches";
import { getTournamentMatches, getTournamentsToAnswer, proposalsQuery } from "@/lib/tournamentQueries";
import { useAlgiersDay } from "@/lib/useAlgiersDay";

/**
 * Today: the day's numbers, the Pitch board and what needs the Pitch Owner.
 * The page changes with the day only; the parts that show the time each follow the minute themselves.
 */
export function HomeView() {
  const today = useAlgiersDay();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<BookingDetailDto | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const pitches = pitchesQuery.data ?? [];

  // Each Pitch's Operating Hours, for its lane.
  const pitchDetails = useQueries({
    queries: pitches.map((pitch) => ({ queryKey: queryKeys.pitch(pitch.id), queryFn: () => api.getPitch(pitch.id) })),
  });

  const bookingsQuery = useQuery({
    queryKey: queryKeys.ownerTodayBookings(null, today.from, today.to),
    queryFn: () => api.getOwnerBookings({ page: 1, pageSize: 100, from: today.from, to: today.to }),
    refetchInterval: LIVE_REFRESH_MS,
  });

  const { hasDirectBookings } = useBookingPanels();
  const directQuery = useQuery({
    queryKey: queryKeys.directBookings(null, today.from, today.to),
    queryFn: () => getAllDirectBookings({ from: today.from, to: today.to }),
    refetchInterval: LIVE_REFRESH_MS,
    enabled: hasDirectBookings,
  });
  const directBookings = directQuery.data ?? [];
  const matchesQuery = useQuery({
    queryKey: queryKeys.tournamentMatches(today.from, today.to),
    queryFn: () => getTournamentMatches({ from: today.from, to: today.to }),
    refetchInterval: LIVE_REFRESH_MS,
    enabled: hasDirectBookings,
  });
  const tournamentMatches = matchesQuery.data ?? [];
  const allBookings = (bookingsQuery.data?.items ?? []) as BookingDetailDto[];
  // An Admin can't read the tournaments, so their matches show as the Bookings they have.
  const bookings = hasDirectBookings ? ordinaryBookings(allBookings) : allBookings;
  const endingWeekly = useQuery({
    queryKey: queryKeys.endingWeeklyBookings(),
    queryFn: () => api.getEndingWeeklyBookings(),
    refetchInterval: LIVE_REFRESH_MS,
    enabled: hasDirectBookings,
  });
  // With a part missing the day would look freer than it is, so they load, fail and retry as one.
  const dayQueries = [bookingsQuery, directQuery, matchesQuery];
  const dayFailed = dayQueries.some((q) => q.isError);
  const dayLoading = dayQueries.some((q) => q.isLoading);
  const pitchName = (id: string) => pitches.find((p) => p.id === id)?.name ?? "a Pitch";

  const actionQueue = useQuery({ queryKey: queryKeys.viewerActionQueue(), queryFn: () => api.getViewerActionQueue() });
  const toAnswer = useQuery({
    queryKey: queryKeys.tournamentsToAnswer(),
    queryFn: getTournamentsToAnswer,
    refetchInterval: LIVE_REFRESH_MS,
    // An Admin hosts none, and the API refuses them.
    enabled: hasDirectBookings,
  });
  const proposals = useQuery({ ...proposalsQuery, enabled: hasDirectBookings });
  // When one part fails, the others still show. A failed query that tries again counts as failed until it succeeds, so nothing blinks.
  const needsQueries = [actionQueue, toAnswer, proposals];
  const failedNeeds = needsQueries.filter((q) => q.isFetched && !q.isSuccess);
  const needsData = needsQueries.some((q) => q.isLoading && !q.isFetched)
    ? null
    : { queue: actionQueue.data, tournaments: toAnswer.data ?? [], proposals: proposals.data ?? [] };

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
  // A Pitch whose details failed keeps its lane, unshaded, with the error above the board.
  const rules = pitches.map((_, i) => pitchDetails[i]?.data?.availabilityRules ?? null);

  return (
    <OwnerShell>
      <PageHeader
        title="Today"
        context={formatAlgiersLongDate(new Date(`${today.dateStr}T12:00:00+01:00`))}
        actions={pitches.length > 0 && <NewBookingButton />}
      />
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
            {/* The numbers and the board share the day's Bookings, so they share one error. */}
            {dayFailed ? (
              <AreaError message="Today's Bookings could not be loaded." onAction={() => void Promise.all(dayQueries.filter((q) => q.isError).map((q) => q.refetch()))} />
            ) : dayLoading ? (
              <NumbersSkeleton />
            ) : (
              <TodayNumbers
                bookings={[...bookings, ...[...directBookings, ...tournamentMatches].map((b) => ({ ...b, pitch: { name: pitchName(b.pitchId) } }))]}
                dateStr={today.dateStr}
                // With one part missing, the count would be too low.
                needsData={failedNeeds.length > 0 ? null : needsData}
                needsFailed={failedNeeds.length > 0}
              />
            )}

            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
              {dayFailed ? (
                <div aria-hidden />
              ) : dayLoading || detailsLoading ? (
                <Skeleton className="h-[480px] rounded-xl" />
              ) : (
                <div className="flex min-w-0 flex-col gap-3">
                  {detailsError && (
                    <AreaError
                      message="Some Operating Hours could not be loaded. Those Pitches are shown open all day."
                      onAction={() => void Promise.all(pitchDetails.filter((q) => q.isError).map((q) => q.refetch()))}
                    />
                  )}
                  <PitchBoard
                    dateStr={today.dateStr}
                    pitches={pitches}
                    rules={rules}
                    bookings={bookings}
                    directBookings={directBookings}
                    tournamentMatches={tournamentMatches}
                    onOpen={setSelected}
                  />
                </div>
              )}

              <div className="flex min-w-0 flex-col gap-6">
                {failedNeeds.length > 0 && (
                  <AreaError
                    message={`${needsQueries.some((q) => q.isSuccess) ? "Some of what" : "What"} needs your action could not be loaded.`}
                    onAction={() => void Promise.all(failedNeeds.map((q) => q.refetch()))}
                  />
                )}
                {needsData ? (
                  <NeedsActionPanel data={needsData} isPartial={failedNeeds.length > 0} onOpenBooking={(id) => void openBookingById(id)} />
                ) : (
                  <Skeleton className="h-64 rounded-xl" />
                )}
                {endingWeekly.isError && (
                  <AreaError message="Weekly Bookings about to end could not be loaded." onAction={() => void endingWeekly.refetch()} />
                )}
                <EndingWeeklyBookings items={endingWeekly.data?.items ?? []} pitchName={pitchName} />
              </div>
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
