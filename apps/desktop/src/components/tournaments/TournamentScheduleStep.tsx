import { useRef, useState, type FormEvent, type ReactNode } from "react";
import type { DirectBookingClash, Pitch } from "@footconnect/shared";
import { ClashSheet } from "@/components/bookings/DirectBookingSheet";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { AreaError } from "@/components/layout/AreaError";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { getFormatBadge, pitchLaneDetail } from "@/lib/formatPitch";
import { problemFor } from "@/lib/formProblems";
import { formatAlgiersDate, formatAlgiersDateTime, HALF_HOURS } from "@/lib/formatTime";
import { checkScheduleOptions, closesAtOf, offeredDays, type NewTournamentForm } from "@/lib/newTournament";
import { countOf, earliestKickOff, matchTeams, tournamentDates } from "@/lib/tournaments";
import { weekdayName } from "@/lib/weeklyBookings";
import { DayInput } from "./DayInput";
import { MatchDays, PlacesNote } from "./MatchDays";
import { MatchObstacles, ObstacleSummary } from "./MatchObstacles";
import { moveButtonId, MoveMatchDialog } from "./MoveMatchDialog";
import type { NewTournamentState } from "./useNewTournament";
import { WizardFooter } from "./WizardFooter";

const SUNDAY = "2026-01-04";
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, name: weekdayName(new Date(Date.parse(SUNDAY) + day * 86_400_000).toISOString().slice(0, 10)) }));

interface TournamentScheduleStepProps {
  form: NewTournamentForm;
  onChange: (patch: Partial<NewTournamentForm>) => void;
  pitches: readonly Pitch[];
  pitchName: (pitchId: string) => string;
  tournament: NewTournamentState;
  /** The earliest first match and why, instead of the note about when entries close. */
  startNote?: string;
  /** What else the times depend on, above the Pitches. */
  children?: ReactNode;
  onCancel: () => void;
  /** Left out when this is the first step. */
  onBack?: () => void;
  onNext: () => void;
}

const focusLater = (id: string) => requestAnimationFrame(() => document.getElementById(id)?.focus());
/** The heading of a long list goes to the top of the page, so the list shows and not only its title. */
function showTimes() {
  const heading = document.getElementById("tournament-times");
  heading?.focus({ preventScroll: true });
  heading?.scrollIntoView({ block: "start" });
}

/** Where and when it can be played. FootConnect proposes a time for every match, and the owner can move any of them. */
export function TournamentScheduleStep({ form, onChange, pitches, pitchName, tournament, startNote, children, onCancel, onBack, onNext }: TournamentScheduleStepProps) {
  const [attempted, setAttempted] = useState(false);
  const [moving, setMoving] = useState<number | null>(null);
  const [clash, setClash] = useState<DirectBookingClash | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const check = checkScheduleOptions(form);
  const problems = attempted && !check.ok ? check.problems : [];
  const { firstDay, lastDay } = offeredDays(form);
  const closesAt = closesAtOf(form);
  const { matches, obstacles } = tournament;
  const movingMatch = matches?.find((match) => match.number === moving);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    if (!check.ok) {
      if (check.problems.length > 1) requestAnimationFrame(() => summary.current?.focus());
      else document.getElementById(check.problems[0]?.field ?? "")?.focus();
      return;
    }
    if (tournament.isProposing) return;
    try {
      await tournament.propose(check.input);
      requestAnimationFrame(showTimes);
    } catch {
      focusLater("tournament-propose-error");
    }
  }

  function review() {
    if (!matches) return document.getElementById("tournament-propose")?.focus();
    if (tournament.problem) return document.getElementById("tournament-problem")?.focus();
    if (!obstacles) return showTimes();
    if (obstacles.clashing.length > 0) return document.getElementById("tournament-obstacles")?.focus();
    onNext();
  }

  const error = (field: string) => {
    const problem = problemFor(problems, field);
    return problem && <FieldError id={`${field}-error`}>{problem}</FieldError>;
  };
  const invalid = (field: string) => {
    const problem = problemFor(problems, field);
    return { "aria-invalid": !!problem, "aria-describedby": problem && `${field}-error` };
  };
  const dates = matches && tournamentDates(matches);

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={(e) => void onSubmit(e)} noValidate className="flex max-w-2xl flex-col gap-6">
        <FormErrorSummary ref={summary} problems={problems} action="propose times" />
        {children}

        <FieldSet className="gap-2">
          <FieldLegend variant="label">Pitches</FieldLegend>
          {pitches.map((pitch, index) => (
            <label
              key={pitch.id}
              className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md border border-border px-3 py-1.5 text-sm text-foreground has-checked:border-primary has-checked:bg-primary/15 has-focus-visible:ring-2 has-focus-visible:ring-ring"
            >
              <input
                type="checkbox"
                // Where the form sends the focus when no Pitch is chosen.
                id={index === 0 ? "tournament-pitches" : undefined}
                className="accent-primary outline-none"
                checked={form.pitchIds.includes(pitch.id)}
                onChange={(e) => onChange({ pitchIds: e.target.checked ? [...form.pitchIds, pitch.id] : form.pitchIds.filter((id) => id !== pitch.id) })}
                {...invalid("tournament-pitches")}
              />
              <span className="flex-1">{pitch.name}</span>
              <span className="text-muted-foreground">
                {pitchLaneDetail(pitch)}
                {!pitch.supportedFormats.includes(form.format) && `, no ${getFormatBadge(form.format)} Game Option`}
              </span>
            </label>
          ))}
          {error("tournament-pitches")}
        </FieldSet>

        <div className="flex flex-col gap-2">
          <div className="flex gap-3">
            <Field className="w-44" data-invalid={!!problemFor(problems, "tournament-first-day")}>
              <FieldLabel htmlFor="tournament-first-day">First day</FieldLabel>
              <DayInput id="tournament-first-day" value={firstDay} onChange={(day) => onChange({ firstDay: day })} {...invalid("tournament-first-day")} />
            </Field>
            <Field className="w-44" data-invalid={!!problemFor(problems, "tournament-last-day")}>
              <FieldLabel htmlFor="tournament-last-day">Last day</FieldLabel>
              <DayInput id="tournament-last-day" value={lastDay} onChange={(day) => onChange({ lastDay: day })} {...invalid("tournament-last-day")} />
            </Field>
          </div>
          {error("tournament-first-day")}
          {error("tournament-last-day")}
          {closesAt && (
            <FieldDescription>{startNote ?? `No match starts before ${formatAlgiersDateTime(earliestKickOff(closesAt))}, 48 hours after entries close.`}</FieldDescription>
          )}
        </div>

        <Field data-invalid={!!problemFor(problems, "tournament-weekdays")}>
          <span id="tournament-weekdays-label" className="text-sm font-medium text-foreground">
            Weekdays
          </span>
          <ToggleGroup
            multiple
            variant="outline"
            aria-labelledby="tournament-weekdays-label"
            value={form.weekdays.map(String)}
            onValueChange={(days) => onChange({ weekdays: days.map(Number) })}
          >
            {WEEKDAYS.map(({ day, name }) => (
              <ToggleGroupItem
                key={day}
                id={day === 0 ? "tournament-weekdays" : undefined}
                value={String(day)}
                aria-label={name}
                className="h-9 px-3 aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground"
              >
                {name.slice(0, 3)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {error("tournament-weekdays")}
        </Field>

        <div className="flex flex-col gap-2">
          <div className="flex gap-3">
            {(
              [
                ["startTime", "From"],
                ["endTime", "To"],
              ] as const
            ).map(([field, label]) => (
              <Field key={field} className="w-28">
                <FieldLabel htmlFor={`tournament-${field}`}>{label}</FieldLabel>
                <NativeSelect
                  id={`tournament-${field}`}
                  className="w-full tabular-nums"
                  value={form[field]}
                  aria-describedby="tournament-hours-help"
                  onChange={(e) => onChange({ [field]: e.target.value })}
                >
                  {HALF_HOURS.map((time) => (
                    <NativeSelectOption key={time} value={time}>
                      {time}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </Field>
            ))}
          </div>
          <FieldDescription id="tournament-hours-help">
            {form.endTime <= form.startTime ? `Until ${form.endTime} the next day. ` : ""}Every match starts and ends in these hours. They can be outside your Operating Hours: you'll see
            which matches are.
          </FieldDescription>
        </div>

        {tournament.proposeError && (
          <Alert id="tournament-propose-error" tabIndex={-1} variant="destructive" className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <AlertTitle>No times were proposed</AlertTitle>
            <AlertDescription>{tournament.proposeError}</AlertDescription>
          </Alert>
        )}
        <div className="flex items-center gap-3">
          <Button id="tournament-propose" type="submit" variant={matches ? "outline" : "default"} className="h-10" aria-disabled={tournament.isProposing}>
            {tournament.isProposing ? "Finding times" : matches ? "Propose again" : "Propose times"}
          </Button>
          {tournament.isMoved && <p className="text-sm text-muted-foreground">Proposing again replaces the times you moved.</p>}
        </div>
      </form>

      {matches && dates && (
        <section aria-labelledby="tournament-times" className="flex max-w-4xl flex-col gap-4">
          <div>
            <h3 id="tournament-times" tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
              {countOf(matches.length, "match", "matches")}, {formatAlgiersDate(dates.startAt)} to {formatAlgiersDate(dates.endAt)}
            </h3>
            <p role="status" className="text-sm text-muted-foreground">
              {tournament.isChecking ? "Checking the calendar" : obstacles && obstacles.clashing.length + obstacles.warned.length === 0 ? "Every time is free." : ""}
            </p>
          </div>
          {tournament.checkFailed && <AreaError message="The calendar could not be checked." onAction={tournament.checkAgain} />}
          {tournament.problem && (
            <Alert id="tournament-problem" tabIndex={-1} variant="destructive" className="focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              <AlertTitle>These times can't be a tournament yet</AlertTitle>
              <AlertDescription>{tournament.problem}. Move one of the matches, or propose times again.</AlertDescription>
            </Alert>
          )}
          {obstacles && (
            <ObstacleSummary
              obstacles={obstacles}
              pitchName={pitchName}
              advice={obstacles.clashing.length > 0 ? "Move the matches that clash, or free their times, before you go on." : "You can go on with these times, or move the matches."}
              onGoTo={(number) => document.getElementById(moveButtonId(number))?.focus()}
            />
          )}
          <PlacesNote />
          <a
            href="#tournament-review"
            className="sr-only focus:not-sr-only focus:w-fit focus:rounded-md focus:text-sm focus:font-medium focus:text-primary focus:underline focus:underline-offset-4 focus:outline-none"
            onClick={(e) => {
              e.preventDefault();
              document.getElementById("tournament-review")?.focus();
            }}
          >
            Skip the matches
          </a>
          <MatchDays
            matches={matches}
            pitchName={pitchName}
            action={(match) => (
              <Button
                id={moveButtonId(match.number)}
                type="button"
                size="sm"
                variant="outline"
                aria-label={`Move match ${match.number}, ${matchTeams(match)}`}
                onClick={() => setMoving(match.number)}
              >
                Move
              </Button>
            )}
            below={(match) => obstacles && <MatchObstacles match={match} onOpenClash={setClash} className="pl-16" />}
          />
        </section>
      )}

      <WizardFooter>
        <Button type="button" variant="outline" className="h-10" onClick={onCancel}>
          Cancel
        </Button>
        {onBack && (
          <Button type="button" variant="outline" className="h-10" onClick={onBack}>
            Back
          </Button>
        )}
        <Button id="tournament-review" type="button" className="h-10" onClick={review} variant={matches ? "default" : "outline"}>
          Next: review
        </Button>
      </WizardFooter>

      {movingMatch && (
        <MoveMatchDialog
          key={movingMatch.number}
          match={movingMatch}
          pitches={pitches}
          onMove={(time) => {
            tournament.move(movingMatch.number, time);
            // On another day its row is a new one, which the dialog can't find while it closes.
            focusLater(moveButtonId(movingMatch.number));
          }}
          onClose={() => setMoving(null)}
        />
      )}
      {clash && (
        <ClashSheet
          clash={clash}
          onClose={() => {
            setClash(null);
            tournament.checkAgain();
          }}
        />
      )}
    </div>
  );
}
