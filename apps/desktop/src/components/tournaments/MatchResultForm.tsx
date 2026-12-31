import { useState } from "react";
import { TOURNAMENT_DISPUTE_HOURS, TOURNAMENT_MOVE_NOTICE_HOURS, type ReportTournamentNoShowInput, type Tournament, type TournamentMatch, type TournamentScoreInput } from "@footconnect/shared";
import { ScoreStepper } from "@/components/matches/ScoreStepper";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api } from "@/lib/api";
import { checkScoreForm, missingScoreCopy, scoreLabel, type ScoreForm } from "@/lib/tournamentMatches";
import { useTournamentCommand } from "./useTournamentCommand";

type Side = "home" | "away";
type Team = NonNullable<TournamentMatch["homeTeam"]>;

interface MatchResultFormProps {
  tournament: Pick<Tournament, "id" | "status">;
  match: TournamentMatch;
  teams: Record<Side, Team>;
}

const SIDES = ["home", "away"] as const;
const LEVEL = { homeScore: 0, awayScore: 0 };

/** The Pitch Owner's score of a match that has ended, with its penalties, or a Walkover for a Team that didn't come. */
export function MatchResultForm({ tournament, match, teams }: MatchResultFormProps) {
  const [form, setForm] = useState<ScoreForm>({ ...LEVEL, shootout: LEVEL });
  const [absent, setAbsent] = useState<readonly Side[]>([]);
  const [tried, setTried] = useState(false);
  const enterScore = useTournamentCommand({
    run: (input: TournamentScoreInput, key) => api.enterTournamentScore(tournament.id, match.id, input, key),
    success: `The score is saved. Each Captain has ${TOURNAMENT_DISPUTE_HOURS} hours to dispute it.`,
  });
  const reportNoShow = useTournamentCommand({
    run: (input: ReportTournamentNoShowInput, key) => api.reportTournamentNoShow(tournament.id, match.id, input, key),
    success: "The no-show is saved.",
  });

  const isSaving = enterScore.isPending || reportNoShow.isPending;
  const error = enterScore.error ?? reportNoShow.error;
  const { needsShootout, input, problem } = checkScoreForm(match, form);
  const walkover = { homeScore: absent.includes("home") ? 0 : 3, awayScore: absent.includes("away") ? 0 : 3, shootout: null, walkover: true };
  // The button names what it saves, because only an Admin can change it afterwards.
  const saves =
    absent.length === 2 ? "both no-shows" : absent.length === 1 ? scoreLabel(walkover) : input ? scoreLabel({ ...form, shootout: input.shootout ?? null, walkover: false }) : "score";

  function edit(change: () => void) {
    enterScore.reset();
    reportNoShow.reset();
    setTried(false);
    change();
  }

  const stepper = (side: Side, what: "score" | "penalties") => {
    const field = `${side}Score` as const;
    const value = what === "score" ? form : form.shootout;
    return (
      <ScoreStepper
        key={side}
        teamName={teams[side].name}
        side={side === "home" ? "HOME" : "AWAY"}
        what={what}
        value={value[field]}
        disabled={isSaving}
        onChange={(next) => edit(() => setForm(what === "score" ? { ...form, [field]: next } : { ...form, shootout: { ...form.shootout, [field]: next } }))}
      />
    );
  };

  return (
    <form
      noValidate
      aria-labelledby="match-result-heading"
      className="space-y-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (isSaving) return;
        setTried(true);
        if (absent.length > 0) reportNoShow.mutate({ teamIds: absent.map((side) => teams[side].id) });
        else if (input) enterScore.mutate(input);
      }}
    >
      <div className="space-y-1">
        <h3 id="match-result-heading" className="text-sm font-semibold text-foreground">
          Score
        </h3>
        {match.missingScore && <p className="text-sm text-muted-foreground">{missingScoreCopy(match.missingScore)}</p>}
      </div>

      <div className="space-y-2">
        {SIDES.map((side) => (
          <div key={side} className="flex items-center justify-between gap-3">
            <span id={`match-${side}-came`} className="min-w-0 break-words text-sm text-foreground">
              {teams[side].name}
            </span>
            <ToggleGroup
              variant="outline"
              aria-labelledby={`match-${side}-came`}
              disabled={isSaving}
              value={[absent.includes(side) ? "absent" : "came"]}
              onValueChange={([next]) => {
                if (next) edit(() => setAbsent(SIDES.filter((other) => (other === side ? next === "absent" : absent.includes(other)))));
              }}
            >
              <ToggleGroupItem value="came" className="h-8 px-3 aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground">
                Came
              </ToggleGroupItem>
              <ToggleGroupItem value="absent" className="h-8 px-3 aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground">
                Didn&apos;t come
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        ))}
      </div>

      {absent.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          {absent.length === 2
            ? `Both Teams lose${match.stage === "FINAL" ? ", and nobody wins the tournament" : ""}.`
            : `${teams[absent[0] === "home" ? "away" : "home"].name} wins 3–0, a Walkover.`}{" "}
          {tournament.status === "CANCELLED"
            ? "The tournament is cancelled, so no Team's reliability changes."
            : `It counts as a no-show, unless the match was moved with less than ${TOURNAMENT_MOVE_NOTICE_HOURS} hours' notice.`}
        </p>
      ) : (
        <div className="grid gap-3">{SIDES.map((side) => stepper(side, "score"))}</div>
      )}
      {absent.length === 0 && needsShootout && (
        <fieldset className="grid gap-3">
          <legend className="mb-3 text-sm font-semibold text-foreground">Penalties</legend>
          {SIDES.map((side) => stepper(side, "penalties"))}
        </fieldset>
      )}

      {tried && absent.length === 0 && problem && (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error.message || "This could not be saved. Try again."}</AlertDescription>
        </Alert>
      )}
      <Button type="submit" aria-disabled={isSaving}>
        {isSaving ? "Saving" : `Save ${saves}`}
      </Button>
    </form>
  );
}
