import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { NewBookingButton } from "@/components/bookings/BookingPanels";
import { ExportBookings } from "@/components/insights/ExportBookings";
import { InsightsNumbers } from "@/components/insights/InsightsNumbers";
import { PitchHours } from "@/components/insights/PitchHours";
import { RequestNumbers } from "@/components/insights/RequestNumbers";
import { UnpaidBookings } from "@/components/insights/UnpaidBookings";
import { AreaError } from "@/components/layout/AreaError";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { bufferNote, hasNothingYet, INSIGHTS_PERIODS, insightsDays, periodLabel, type InsightsPeriod, type InsightsSearch } from "@/lib/insights";
import { INSIGHTS_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";
import { useAlgiersDay } from "@/lib/useAlgiersDay";

const DEFAULT_PERIOD: InsightsPeriod = "this-month";

/** Insights: what the owner's Pitches brought in over a period, when they are full, what became of the requests and who still owes. */
export function InsightsView() {
  const search = useSearch({ from: "/_authenticated/insights" });
  const navigate = useNavigate({ from: "/insights" });
  const { dateStr: today } = useAlgiersDay();

  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const pitches = pitchesQuery.data;
  const pitch = pitches?.find((p) => p.id === search.pitchId);
  // Without the list, the address is trusted: a Pitch never turns into all of them because the list failed.
  const pitchId = pitches ? pitch?.id : search.pitchId;

  const period = search.period ?? DEFAULT_PERIOD;
  const days = insightsDays(period, today);
  const periodName = INSIGHTS_PERIODS.find(({ value }) => value === period)!.label.toLowerCase();
  const isOver = days.endDay < today;

  const query = { ...days, pitchId };
  const insightsQuery = useQuery({
    queryKey: queryKeys.insights(query),
    queryFn: () => api.getInsights(query),
    refetchInterval: INSIGHTS_REFRESH_MS,
  });
  const insights = insightsQuery.data;
  const isLoading = !insights && !insightsQuery.isError;

  function choose(next: InsightsSearch) {
    void navigate({ search: (prev) => ({ ...prev, ...next }), replace: true });
  }

  return (
    <OwnerShell busy={isLoading}>
      <PageHeader
        title="Insights"
        context={periodLabel(days)}
        actions={
          <div className="flex items-center gap-2">
            <NativeSelect
              aria-label="Period"
              value={period}
              onChange={(e) => choose({ period: e.target.value === DEFAULT_PERIOD ? undefined : (e.target.value as InsightsPeriod) })}
            >
              {INSIGHTS_PERIODS.map(({ value, label }) => (
                <NativeSelectOption key={value} value={value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <NativeSelect aria-label="Pitch" className="max-w-56" value={pitchId ?? ""} onChange={(e) => choose({ pitchId: e.target.value || undefined })}>
              <NativeSelectOption value="">All Pitches</NativeSelectOption>
              {pitchId && !pitch && <NativeSelectOption value={pitchId}>Chosen Pitch</NativeSelectOption>}
              {pitches?.map(({ id, name, isActive }) => (
                <NativeSelectOption key={id} value={id}>
                  {isActive ? name : `${name} (inactive)`}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <ExportBookings query={query} disabled={!insights?.bookings.total} />
          </div>
        }
      />
      <div className="flex w-full flex-col gap-6 p-4 md:p-6">
        {pitchesQuery.isError && !pitches && (
          <AreaError message="Your Pitches could not be loaded, so you can't choose another." onAction={() => void pitchesQuery.refetch()} />
        )}
        {insightsQuery.isError && (
          <AreaError
            message={insights ? "The latest numbers could not be loaded. These may be out of date." : "Your numbers could not be loaded."}
            onAction={() => void insightsQuery.refetch()}
          />
        )}

        {pitches?.length === 0 ? (
          <NothingYet title="Create your first Pitch">
            <Link to="/pitches/new" className={buttonVariants()}>
              New Pitch
            </Link>
          </NothingYet>
        ) : (
          <>
            {isLoading && <NumbersSkeleton />}
            {insights && hasNothingYet(insights) && (
              <NothingYet title={`No Bookings${pitch ? ` on ${pitch.name}` : ""} ${periodName}${isOver ? "" : " yet"}`}>
                <NewBookingButton start={pitch && { pitchId: pitch.id }} />
              </NothingYet>
            )}
            {insights && (
              <InsightsNumbers
                insights={insights}
                // A Booking that runs past midnight can still be on after the period's last day.
                stillToCome={!isOver ? `Still to come ${periodName}` : insights.money.stillToComeAmountMinor > 0 ? "Still to come" : null}
              />
            )}
            <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
              {insights ? (
                <PitchHours hours={insights.hours} bufferNote={bufferNote(pitches ?? [], pitchId)} />
              ) : isLoading ? (
                <Skeleton className="h-[480px] rounded-xl" />
              ) : (
                <div aria-hidden />
              )}
              <div className="flex min-w-0 flex-col gap-6">
                {insights ? <RequestNumbers requests={insights.requests} /> : isLoading && <Skeleton className="h-64 rounded-xl" />}
                <UnpaidBookings query={query} />
              </div>
            </div>
          </>
        )}
      </div>
    </OwnerShell>
  );
}

/** What will appear here, for an owner without a Pitch or a Booking. */
function NothingYet({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Empty className="border border-border">
      <EmptyHeader className="max-w-md">
        <EmptyTitle>{title}</EmptyTitle>
        <EmptyDescription>
          <p>With Bookings, this page shows:</p>
          <ul className="mt-2 list-disc pl-5 text-left text-wrap">
            <li>the money you took, what is unpaid and what is still to come</li>
            <li>the hours your Pitches are full, and the ones that stay empty</li>
            <li>how many Bookings came from FootConnect, and how many you added</li>
            <li>how fast you answer requests, and what the expired ones were worth</li>
          </ul>
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{children}</EmptyContent>
    </Empty>
  );
}

function NumbersSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 xl:grid-cols-4" aria-hidden>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-32 rounded-xl" />
      ))}
    </div>
  );
}
