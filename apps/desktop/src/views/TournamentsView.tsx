import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import type { HostedTournament } from "@footconnect/shared";
import { AreaError } from "@/components/layout/AreaError";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { PaymentStatusBadge } from "@/components/bookings/PaymentStatusBadge";
import { TournamentPhaseBadge } from "@/components/tournaments/TournamentPhaseBadge";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/formatMoney";
import { formatAlgiersDate, formatAlgiersDateTime } from "@/lib/formatTime";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";
import { entryCounts, isHostedByPlayer, splitTournaments, tournamentPhase, tournamentTerms } from "@/lib/tournaments";
import { useNow } from "@/lib/useNow";
import { cn } from "@/lib/utils";

/** Tournaments: the ones on the owner's Pitches, theirs and the Players', those to follow first. */
export function TournamentsView() {
  const now = useNow();
  const query = useQuery({ queryKey: queryKeys.hostedTournaments(), queryFn: () => api.listHostedTournaments(), refetchInterval: LIVE_REFRESH_MS });
  const { current, past } = splitTournaments(query.data ?? [], now);

  return (
    <OwnerShell busy={query.isLoading}>
      <PageHeader
        title="Tournaments"
        context="Fill your free hours with 15 or 31 matches at once."
        actions={
          <Link to="/tournaments/new" className={cn(buttonVariants(), "h-9")}>
            <Plus aria-hidden />
            New tournament
          </Link>
        }
      />
      <div className="flex w-full max-w-5xl flex-col gap-8 p-4 md:p-6">
        {query.data ? (
          <>
            {current.length > 0 ? (
              <TournamentList title="Current" tournaments={current} now={now} />
            ) : (
              <Empty className="border border-border">
                <EmptyHeader>
                  <EmptyTitle>{past.length > 0 ? "No current tournament" : "Host your first tournament"}</EmptyTitle>
                  <EmptyDescription>You choose the Pitches, the days and the hours, and FootConnect proposes a time for every match.</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Link to="/tournaments/new" className={buttonVariants()}>
                    New tournament
                  </Link>
                </EmptyContent>
              </Empty>
            )}
            {past.length > 0 && <TournamentList title="Past" tournaments={past} now={now} />}
          </>
        ) : query.isError ? (
          <AreaError message="Your tournaments could not be loaded." onAction={() => void query.refetch()} />
        ) : (
          <Skeleton className="h-48 rounded-xl" />
        )}
      </div>
    </OwnerShell>
  );
}

function TournamentList({ title, tournaments, now }: { title: string; tournaments: readonly HostedTournament[]; now: Date }) {
  const id = `tournaments-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-base font-semibold text-foreground">
        {title}
      </h2>
      <ul className="flex flex-col gap-3">
        {tournaments.map((tournament) => {
          const phase = tournamentPhase(tournament, now);
          return (
            <li key={tournament.id} className="relative flex flex-col gap-1 rounded-xl border border-border bg-card p-4 text-sm hover:border-primary/40">
              <div className="flex items-start justify-between gap-3">
                <h3 className="min-w-0 text-base font-semibold break-words text-foreground">
                  {/* The whole card opens the tournament, with one link to it. */}
                  <Link
                    to="/tournaments/$id"
                    params={{ id: tournament.id }}
                    className="rounded-sm outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    {tournament.name}
                  </Link>
                </h3>
                <TournamentPhaseBadge phase={phase} />
              </div>
              <p className="text-muted-foreground tabular-nums">
                {tournamentTerms(tournament)}. {formatAlgiersDate(tournament.startAt)} to {formatAlgiersDate(tournament.endAt)}.
              </p>
              <p className="text-foreground tabular-nums">
                {entryCounts(tournament)}
                {phase === "open" && <span className="text-muted-foreground">. Entries close {formatAlgiersDateTime(tournament.closesAt)}.</span>}
              </p>
              {(isHostedByPlayer(tournament) || tournament.price) && (
                <p className="flex flex-wrap items-center gap-2 text-foreground tabular-nums">
                  {[isHostedByPlayer(tournament) && `Hosted by ${tournament.host.displayName}, a Player`, tournament.price && `Price ${formatDzd(tournament.price.amountMinor)}`].filter(Boolean).join(". ")}
                  {tournament.price && <PaymentStatusBadge status={tournament.price.paymentStatus} />}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
