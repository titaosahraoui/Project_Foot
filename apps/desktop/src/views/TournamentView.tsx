import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { TOURNAMENT_MIN_TEAMS, type Tournament, type TournamentEntry, type TournamentMatch } from "@footconnect/shared";
import { useBookingPanels } from "@/components/bookings/BookingPanels";
import { AreaError } from "@/components/layout/AreaError";
import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Facts } from "@/components/tournaments/Facts";
import { MatchDays, PlacesNote } from "@/components/tournaments/MatchDays";
import { CancelTournamentDialog, ClosingDateDialog, DrawDialog } from "@/components/tournaments/TournamentDialogs";
import { TournamentGroups } from "@/components/tournaments/TournamentGroups";
import { TournamentKnockout } from "@/components/tournaments/TournamentKnockout";
import { TournamentPhaseBadge } from "@/components/tournaments/TournamentPhaseBadge";
import { TournamentPrice } from "@/components/tournaments/TournamentPrice";
import { TournamentTeams } from "@/components/tournaments/TournamentTeams";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { formatAlgiersDate, formatAlgiersDateTime } from "@/lib/formatTime";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";
import { canEnterScore, matchTitle, scoreLabel } from "@/lib/tournamentMatches";
import {
  canDraw,
  countEntries,
  countOf,
  drawDeadline,
  entryCounts,
  entryFeeCopy,
  hostCopy,
  isHostedByPlayer,
  ownerActions,
  phaseOf,
  TOURNAMENT_TABS,
  tournamentDates,
  tournamentTerms,
  type TournamentTab,
} from "@/lib/tournaments";
import { useNow } from "@/lib/useNow";

const TAB_LABELS: Record<TournamentTab, string> = { teams: "Teams", schedule: "Schedule", groups: "Groups", knockout: "Knockout" };
type OpenDialog = "draw" | "closing" | "cancel";

/** One tournament: where it stands, what the owner can do now, its Teams and its schedule. */
export function TournamentView() {
  const { id } = useParams({ from: "/_authenticated/tournaments/$id/" });
  const tournamentQuery = useQuery({ queryKey: queryKeys.tournament(id), queryFn: () => api.getTournament(id), refetchInterval: LIVE_REFRESH_MS });
  const entriesQuery = useQuery({ queryKey: queryKeys.tournamentEntries(id), queryFn: () => api.listTournamentEntries(id), refetchInterval: LIVE_REFRESH_MS });
  // The page's counts and what it offers come from both, so they load, fail and retry as one.
  const queries = [tournamentQuery, entriesQuery];
  const name = tournamentQuery.data?.name ?? "Tournament";

  return (
    <OwnerShell busy={queries.some((query) => query.isLoading)}>
      <PageHeader title={name} breadcrumb={[{ label: "Tournaments", to: "/tournaments" }, { label: name }]} />
      <div className="flex w-full max-w-6xl flex-col gap-6 p-4 md:p-6">
        {tournamentQuery.data && entriesQuery.data ? (
          <TournamentPage tournament={tournamentQuery.data} entries={entriesQuery.data} />
        ) : queries.some((query) => query.isError) ? (
          <>
            <AreaError
              message={queries.find((query) => query.error)?.error?.message || "This tournament could not be loaded."}
              onAction={() => void Promise.all(queries.filter((query) => query.isError).map((query) => query.refetch()))}
            />
            <Link to="/tournaments" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
              Back to Tournaments
            </Link>
          </>
        ) : (
          <Skeleton className="h-72 rounded-xl" />
        )}
      </div>
    </OwnerShell>
  );
}

function TournamentPage({ tournament, entries }: { tournament: Tournament; entries: readonly TournamentEntry[] }) {
  // Entries close to the minute, and what the page offers changes with them.
  const now = useNow(tournament.closesAt);
  const { tab = "teams" } = useSearch({ from: "/_authenticated/tournaments/$id/" });
  const navigate = useNavigate({ from: "/tournaments/$id/" });
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  const { openTournamentMatch } = useBookingPanels();
  const pitchName = (pitchId: string) => pitchesQuery.data?.find((pitch) => pitch.id === pitchId)?.name ?? "A Pitch";

  const phase = phaseOf(tournament, now);
  const counts = countEntries(entries);
  const { startAt, endAt } = tournamentDates(tournament.matches);
  const isBeforeDraw = phase === "open" || phase === "draw";
  const actions = ownerActions(tournament);
  const close = () => setDialog(null);

  return (
    <>
      <section aria-labelledby="tournament-summary" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* A dialog gives the focus back here, because its button may be gone. */}
          <h2 id="tournament-summary" tabIndex={-1} className="text-base font-semibold text-foreground tabular-nums outline-none">
            {entryCounts({ ...counts, entryFeeAmountMinor: tournament.entryFeeAmountMinor })}
          </h2>
          <TournamentPhaseBadge phase={phase} />
          <div className="ml-auto flex gap-2">
            {isBeforeDraw && actions.has("edit") && (
              <Button type="button" variant="outline" className="h-9" onClick={() => setDialog("closing")}>
                Change closing date
              </Button>
            )}
            {actions.has("cancel") && (
              <Button type="button" variant="outline" className="h-9 text-destructive" onClick={() => setDialog("cancel")}>
                Cancel tournament
              </Button>
            )}
          </div>
        </div>

        {phase === "draw" && <DrawAlert tournament={tournament} accepted={counts.accepted} onDraw={() => setDialog("draw")} />}
        {tournament.cancelledAt && (
          <Alert>
            <AlertTitle>Cancelled on {formatAlgiersDateTime(tournament.cancelledAt)}</AlertTitle>
            {tournament.cancellationReason && <AlertDescription>{tournament.cancellationReason}</AlertDescription>}
          </Alert>
        )}

        <Facts
          items={[
            ["Game", tournamentTerms(tournament)],
            ["Host", isHostedByPlayer(tournament) && hostCopy(tournament)],
            ["Price", tournament.price && <TournamentPrice tournamentId={tournament.id} price={tournament.price} />],
            ["Entry Fee", entryFeeCopy(tournament)],
            ["Winner", tournament.winner?.name],
            ["Prize", tournament.prize],
            ["Note", tournament.note],
            [phase === "open" ? "Entries close" : "Entries closed", formatAlgiersDateTime(tournament.closesAt)],
            ["Matches", `${countOf(tournament.matches.length, "match", "matches")}, ${formatAlgiersDate(startAt)} to ${formatAlgiersDate(endAt)}`],
          ]}
        />
      </section>

      <Tabs value={tab} onValueChange={(next) => void navigate({ search: { tab: next as TournamentTab }, replace: true })} className="gap-6">
        <TabsList variant="line" aria-label="Tournament" className="h-auto w-full justify-start border-b border-border">
          {TOURNAMENT_TABS.map((value) => (
            <TabsTrigger key={value} value={value} className="min-h-10 flex-none px-4">
              {TAB_LABELS[value]}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="teams">
          <TournamentTeams tournament={{ ...tournament, accepted: counts.accepted }} entries={entries} phase={phase} now={now} />
        </TabsContent>
        <TabsContent value="schedule" className="flex max-w-5xl flex-col gap-4">
          {tournament.matches.some((match) => !match.homeTeam || !match.awayTeam) && <PlacesNote isDrawn={tournament.status === "DRAWN"} />}
          <MatchDays
            matches={tournament.matches}
            pitchName={pitchName}
            action={(match) => <MatchAction match={match} title={matchTitle(match, tournament.matches)} now={now} onOpen={() => openTournamentMatch(tournament, match.id, openButtonId(match))} />}
          />
        </TabsContent>
        <TabsContent value="groups">
          <TournamentGroups groups={tournament.groups} />
        </TabsContent>
        <TabsContent value="knockout">
          <TournamentKnockout
            matches={tournament.matches}
            pitchName={pitchName}
            now={now}
            buttonId={openButtonId}
            onOpen={(match) => openTournamentMatch(tournament, match.id, openButtonId(match))}
          />
        </TabsContent>
      </Tabs>

      {dialog === "draw" && <DrawDialog tournament={tournament} entries={entries} onClose={close} />}
      {dialog === "closing" && <ClosingDateDialog tournament={tournament} entries={entries} onClose={close} />}
      {dialog === "cancel" && <CancelTournamentDialog tournament={tournament} entries={entries} onClose={close} />}
    </>
  );
}

/** The button that opens a match, wherever a move has put it in the list. The Schedule and Knockout tabs are never shown together. */
const openButtonId = ({ number }: Pick<TournamentMatch, "number">) => `open-match-${number}`;

/** A match's score, or what is missing, and the button that opens its panel. */
function MatchAction({ match, title, now, onOpen }: { match: TournamentMatch; title: string; now: Date; onOpen: () => void }) {
  const isDue = canEnterScore(match, now);
  return (
    <span className="flex w-56 shrink-0 items-center justify-end gap-3">
      {match.score ? (
        <span className="text-right font-medium text-foreground tabular-nums">{scoreLabel(match.score)}</span>
      ) : (
        !match.hasTime && <span className="text-right text-muted-foreground">No time on the Pitch</span>
      )}
      <Button id={openButtonId(match)} type="button" size="sm" variant={isDue ? "default" : "outline"} aria-label={`${isDue ? "Enter the score of" : "Open"} ${title}`} onClick={onOpen}>
        {isDue ? "Enter score" : "Open"}
      </Button>
    </span>
  );
}

/** Entries have closed: the draw is to make, by the owner or by the Player who hosts, or there are too few Teams for one. */
function DrawAlert({ tournament, accepted, onDraw }: { tournament: Tournament; accepted: number; onDraw: () => void }) {
  const deadline = formatAlgiersDateTime(drawDeadline(tournament.closesAt));
  const isReady = canDraw({ places: tournament.places, accepted });
  const canMake = ownerActions(tournament).has("draw");
  const host = tournament.host.displayName;
  return (
    <Alert className="border-warning/40">
      <AlertTitle>
        {isReady
          ? `${canMake ? "Make the" : "The Host makes the"} draw with ${countOf(accepted, "Team")}`
          : `The draw needs ${TOURNAMENT_MIN_TEAMS[tournament.places]} Teams, and ${accepted === 0 ? "none is" : accepted === 1 ? "1 is" : `${accepted} are`} in`}
      </AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <p>
          {isReady
            ? `Entries are closed. If ${canMake ? "you don't make" : `${host} doesn't make`} the draw by ${deadline}, FootConnect makes it.`
            : `${canMake ? "Change" : `${host} can change`} the closing date to accept more. If nothing changes by ${deadline}, FootConnect cancels the tournament.`}
        </p>
        {isReady && canMake && (
          <Button type="button" onClick={onDraw}>
            Make the draw
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}

