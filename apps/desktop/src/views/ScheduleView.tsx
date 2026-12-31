import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import type { BookingDetailDto, Pitch } from "@footconnect/shared";
import { NewBookingButton, useBookingPanels } from "@/components/bookings/BookingPanels";
import { BookingSheet } from "@/components/bookings/BookingSheet";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { ScheduleDayColumn } from "@/components/schedule/ScheduleDayColumn";
import { ScheduleWeekBar, WEEK_HEADING_ID } from "@/components/schedule/ScheduleWeekBar";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { getAllDirectBookings } from "@/lib/bookingQueries";
import { getSurfaceLabel } from "@/lib/formatPitch";
import { getTodayBoundaries, getWeekBoundaries } from "@/lib/formatTime";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";
import { buildPitchWeekSchedule } from "@/lib/scheduleCalendar";
import { resolveSchedulePitchId } from "@/lib/scheduleSearch";
import { ordinaryBookings } from "@/lib/tournamentMatches";
import { heldMatches } from "@/lib/tournamentProposals";
import { getTournamentMatches, proposalsQuery } from "@/lib/tournamentQueries";
import { cn } from "@/lib/utils";

/** Schedule: one Pitch's week, Sunday to Saturday in Algiers, with its hours, Closures, Bookings, Direct Bookings, tournament matches and the times offers hold. */
export function ScheduleView() {
  const { pitchId: urlPitchId } = useSearch({ from: "/_authenticated/schedule" });
  const navigate = useNavigate({ from: "/schedule" });
  const [chosenPitchId, setChosenPitchId] = useState<string | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selected, setSelected] = useState<BookingDetailDto | null>(null);

  const pitchesQuery = useQuery({
    queryKey: queryKeys.myPitches(),
    queryFn: () => api.getMyPitches(),
  });
  const pitches = pitchesQuery.data;
  const selectedPitchId = resolveSchedulePitchId(pitches, chosenPitchId, urlPitchId);

  function selectPitch(pitchId: string) {
    setChosenPitchId(pitchId);
    void navigate({ search: (prev) => ({ ...prev, pitchId }), replace: true });
  }

  const week = useMemo(() => getWeekBoundaries(new Date(), weekOffset), [weekOffset]);
  const todayDateStr = getTodayBoundaries().dateStr;

  const pitchQuery = useQuery({
    queryKey: queryKeys.pitch(selectedPitchId),
    queryFn: () => api.getPitch(selectedPitchId as string),
    enabled: !!selectedPitchId,
  });

  const bookingsQuery = useQuery({
    queryKey: queryKeys.ownerScheduleBookings(selectedPitchId, week.from, week.to),
    queryFn: () => api.getOwnerBookings({ pitchId: selectedPitchId as string, from: week.from, to: week.to, pageSize: 100 }),
    refetchInterval: LIVE_REFRESH_MS,
    enabled: !!selectedPitchId,
  });

  const { hasDirectBookings, openDirectBooking, openTournamentMatch } = useBookingPanels();
  const directQuery = useQuery({
    queryKey: queryKeys.directBookings(selectedPitchId, week.from, week.to),
    queryFn: () => getAllDirectBookings({ pitchId: selectedPitchId as string, from: week.from, to: week.to }),
    refetchInterval: LIVE_REFRESH_MS,
    enabled: hasDirectBookings && !!selectedPitchId,
  });

  const matchesQuery = useQuery({
    queryKey: queryKeys.tournamentMatches(week.from, week.to),
    queryFn: () => getTournamentMatches({ from: week.from, to: week.to }),
    refetchInterval: LIVE_REFRESH_MS,
    enabled: hasDirectBookings,
  });

  // Their offers hold times too.
  const offersQuery = useQuery({ ...proposalsQuery, enabled: hasDirectBookings });

  const weekQueries = [bookingsQuery, directQuery, matchesQuery, offersQuery];
  const weekFailed = weekQueries.some((query) => query.isError);
  const loadError = weekQueries.find((query) => query.error)?.error ?? pitchQuery.error;

  const schedule = useMemo(
    () =>
      buildPitchWeekSchedule({
        days: week.days,
        pitch: pitchQuery.data,
        // An Admin can't read the tournaments, so their matches show as the Bookings they have.
        bookings: hasDirectBookings ? ordinaryBookings(bookingsQuery.data?.items ?? []) : (bookingsQuery.data?.items ?? []),
        directBookings: directQuery.data,
        tournamentMatches: matchesQuery.data,
        heldMatches: heldMatches(offersQuery.data ?? [], week),
        todayDateStr,
      }),
    [week, pitchQuery.data, bookingsQuery.data, directQuery.data, matchesQuery.data, offersQuery.data, hasDirectBookings, todayDateStr],
  );

  return (
    <OwnerShell>
      <PageHeader
        title="Pitch schedule"
        actions={selectedPitchId && <NewBookingButton start={{ pitchId: selectedPitchId, dateStr: weekOffset > 0 ? week.days[0]?.dateStr : undefined }} />}
      />
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 p-4 md:p-8">
        {pitchesQuery.isLoading ? (
          <div className="flex flex-col items-center justify-center py-24 text-center" aria-busy="true">
            <div className="mb-4 size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
            <span className="font-mono text-xs text-muted-foreground">Loading pitches and schedule in Algiers time.</span>
          </div>
        ) : pitchesQuery.isError ? (
          <div role="alert" className="flex flex-col items-center justify-center rounded-xl border border-destructive/20 bg-destructive/5 p-6 py-12 text-center">
            <span className="mb-2 text-3xl" aria-hidden="true">
              ⚠️
            </span>
            <h2 className="font-heading text-lg font-bold text-destructive">FAILED TO LOAD PITCHES</h2>
            <p className="mt-1 mb-4 max-w-md text-xs text-muted-foreground">
              {pitchesQuery.error instanceof Error ? pitchesQuery.error.message : "Unable to load pitches."}
            </p>
            <Button type="button" variant="outline" size="lg" onClick={() => void pitchesQuery.refetch()}>
              Retry
            </Button>
          </div>
        ) : !pitches || pitches.length === 0 ? (
          <NoPitches />
        ) : (
          <>
            <PitchSelector pitches={pitches} selectedPitchId={selectedPitchId} onSelect={selectPitch} />

            <ScheduleWeekBar weekLabel={week.weekLabel} weekOffset={weekOffset} onWeekOffsetChange={setWeekOffset} totals={schedule.totals} />

            {loadError && (
              <div role="alert" className="flex items-center justify-between gap-3 rounded-lg border border-destructive/20 bg-destructive/5 p-4 text-xs text-destructive">
                <span>
                  {weekFailed ? "Failed to load bookings: " : "Failed to load the Pitch: "}
                  {loadError instanceof Error ? loadError.message : "Network error."}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    for (const query of [...weekQueries, pitchQuery]) if (query.isError) void query.refetch();
                  }}
                >
                  Retry
                </Button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-7">
              {schedule.days.map((day) => (
                <ScheduleDayColumn
                  key={day.dateStr}
                  day={day}
                  isLoading={pitchQuery.isLoading || weekQueries.some((query) => query.isLoading)}
                  onSelectBooking={(booking) => setSelected(booking.raw)}
                  onSelectDirect={openDirectBooking}
                  onSelectMatch={({ tournament, match }) => openTournamentMatch(tournament, match.id, WEEK_HEADING_ID)}
                />
              ))}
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

function PitchSelector({ pitches, selectedPitchId, onSelect }: { pitches: Pitch[]; selectedPitchId: string | null; onSelect: (pitchId: string) => void }) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-bold tracking-wider text-primary uppercase">Pitches</span>
          <span className="text-xs text-muted-foreground">Select a Pitch to view week schedule</span>
        </div>
        {selectedPitchId && (
          <Link
            to="/pitches/$id"
            params={{ id: selectedPitchId }}
            className="flex items-center gap-1 font-mono text-xs text-muted-foreground transition-colors hover:text-foreground"
          >
            <span>Pitch Settings</span>
            <span aria-hidden="true">↗</span>
          </Link>
        )}
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-2" role="group" aria-label="Pitch">
        {pitches.map((pitch) => {
          const isSelected = pitch.id === selectedPitchId;
          return (
            <button
              key={pitch.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelect(pitch.id)}
              className={cn(
                "flex shrink-0 items-center gap-2.5 rounded-lg border px-4 py-2.5 font-heading text-xs font-bold transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                isSelected ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:border-ring/40 hover:text-foreground",
              )}
            >
              <span aria-hidden="true">🏟️</span>
              <span className="tracking-wide">{pitch.name}</span>
              <span className={cn("rounded-md px-2 py-0.5 font-mono text-[10px]", isSelected ? "bg-primary-foreground/15" : "bg-muted")}>
                {getSurfaceLabel(pitch.surface)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function NoPitches() {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/50 p-8 py-16 text-center">
      <span className="mb-3 text-4xl" aria-hidden="true">
        🏟️
      </span>
      <h2 className="font-heading text-2xl font-bold text-foreground">NO PITCHES FOUND</h2>
      <p className="mt-2 mb-6 max-w-md text-sm text-muted-foreground">
        You need at least one Pitch with Operating Hours to view and manage its weekly schedule.
      </p>
      <Link
        to="/pitches/new"
        className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-primary px-6 py-2.5 font-heading text-xs font-bold tracking-wider text-primary-foreground uppercase transition-colors hover:bg-primary/80"
      >
        <span aria-hidden="true">＋</span>
        <span>Create First Pitch</span>
      </Link>
    </div>
  );
}
