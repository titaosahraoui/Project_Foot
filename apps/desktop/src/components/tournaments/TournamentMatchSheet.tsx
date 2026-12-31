import { useEffect, useRef, useState } from "react";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Info } from "lucide-react";
import type { DirectBookingClash, Tournament } from "@footconnect/shared";
import { BookingStatusBadge } from "@/components/bookings/BookingSheetHeader";
import { ClashSheet } from "@/components/bookings/DirectBookingSheet";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/api";
import { getFormatBadge } from "@/lib/formatPitch";
import { formatAlgiersLongDate, formatAlgiersTime } from "@/lib/formatTime";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { durationLabel } from "@/lib/pitchForm";
import { queryKeys } from "@/lib/queryKeys";
import { canEnterScore, matchName, matchNote, matchStatus, matchTitle, scoreLabel } from "@/lib/tournamentMatches";
import { useNow } from "@/lib/useNow";
import { MatchResultForm } from "./MatchResultForm";
import { MOVE_PITCH_ID } from "./MatchTimeFields";
import { MoveMatchForm } from "./MoveMatchForm";

interface TournamentMatchSheetProps {
  matchId: string;
  /** Shown until the current one arrives. */
  initialTournament: Tournament;
  /** `hasChanged` when the match got a score or another time meanwhile, so what opened the panel may go away. */
  onClose: (hasChanged: boolean) => void;
}

/** One match of a tournament in a panel at the right: its stage, both Teams, the score, a no-show and moving it. */
export function TournamentMatchSheet({ matchId, initialTournament, onClose }: TournamentMatchSheetProps) {
  const [moving, setMoving] = useState(false);
  const [clash, setClash] = useState<DirectBookingClash | null>(null);
  const isSaving = useIsMutating() > 0;

  const query = useQuery({
    queryKey: queryKeys.tournament(initialTournament.id),
    queryFn: () => api.getTournament(initialTournament.id),
    refetchInterval: LIVE_REFRESH_MS,
  });
  const pitchesQuery = useQuery({ queryKey: queryKeys.myPitches(), queryFn: () => api.getMyPitches() });
  // The draw drops the matches of empty places, maybe while one of them is open.
  const isDropped = query.data !== undefined && !query.data.matches.some(({ id }) => id === matchId);
  const tournament = query.data && !isDropped ? query.data : initialTournament;
  const match = tournament.matches.find(({ id }) => id === matchId)!;
  const now = useNow(match.endAt);

  const { homeTeam, awayTeam, score } = match;
  const name = matchName(match, tournament.matches);
  const title = matchTitle(match, tournament.matches);
  const note = isDropped ? "The draw left this match out, because one of its places stayed empty." : matchNote(match, tournament, now);
  const canMove = match.canMove && !isDropped;
  const isMoving = moving && canMove;
  const hasScore = score !== null;

  const [opened] = useState(match);
  const close = () => onClose(hasScore !== (opened.score !== null) || match.startAt !== opened.startAt || match.pitchId !== opened.pitchId);

  // The button that was pressed goes away with its view, which would leave the keyboard nowhere.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (isMoving) document.getElementById(MOVE_PITCH_ID)?.focus();
    else if (document.activeElement === document.body) heading.current?.focus();
  }, [isMoving, hasScore]);

  return (
    <Sheet open onOpenChange={(next) => !next && !isSaving && close()} disablePointerDismissal={isSaving || isMoving}>
      <SheetContent side="right" className="w-full gap-0 p-0 data-[side=right]:sm:max-w-[440px]">
        <SheetHeader className="gap-3 border-b border-border p-6 pr-12">
          <div>
            <BookingStatusBadge {...matchStatus(match, now)} />
          </div>
          <SheetTitle ref={heading} tabIndex={-1} className="font-sans text-lg font-semibold outline-none">
            {title}
          </SheetTitle>
          <SheetDescription className="tabular-nums">
            {formatAlgiersLongDate(match.startAt)}, {formatAlgiersTime(match.startAt)} to {formatAlgiersTime(match.endAt)}.{" "}
            {pitchesQuery.data?.find((pitch) => pitch.id === match.pitchId)?.name ?? "Pitch"}. {getFormatBadge(tournament.format)}, {durationLabel(tournament.durationMinutes)}.
          </SheetDescription>
          <p className="text-sm text-muted-foreground">
            <Link to="/tournaments/$id" params={{ id: tournament.id }} className="text-foreground underline underline-offset-4" onClick={close}>
              {tournament.name}
            </Link>
            {title !== name && `, ${name}`}
          </p>
        </SheetHeader>

        {isMoving ? (
          <MoveMatchForm tournamentId={tournament.id} match={match} now={now} onOpenClash={setClash} onDone={() => setMoving(false)} />
        ) : (
          <>
            <div className="flex-1 space-y-6 overflow-y-auto p-6">
              {score && (
                <section aria-labelledby="match-score-heading" className="space-y-1">
                  <h3 id="match-score-heading" className="text-sm font-semibold text-foreground">
                    Score
                  </h3>
                  <p className="text-2xl font-semibold text-foreground tabular-nums">{scoreLabel(score)}</p>
                </section>
              )}
              {note && (
                <Alert role="note">
                  <Info aria-hidden />
                  <AlertDescription className="text-foreground">{note}</AlertDescription>
                </Alert>
              )}
              {homeTeam && awayTeam && canEnterScore(match, now) && (
                <MatchResultForm tournament={tournament} match={match} teams={{ home: homeTeam, away: awayTeam }} />
              )}
            </div>
            {canMove && (
              <SheetFooter className="flex-row justify-end gap-2 border-t border-border p-4">
                <Button type="button" variant="outline" aria-disabled={isSaving} onClick={() => !isSaving && setMoving(true)}>
                  Move match
                </Button>
              </SheetFooter>
            )}
          </>
        )}

        {clash && <ClashSheet clash={clash} onClose={() => setClash(null)} />}
      </SheetContent>
    </Sheet>
  );
}
