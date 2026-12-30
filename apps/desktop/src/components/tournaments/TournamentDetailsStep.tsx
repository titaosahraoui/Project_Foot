import { useRef, useState, type FormEvent } from "react";
import { BOOKING_MESSAGE_MAX_LENGTH, TOURNAMENT_ENTRIES_CLOSE_HOURS, TOURNAMENT_MIN_TEAMS, type MatchFormat, type TournamentPlaces } from "@footconnect/shared";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { problemFor } from "@/lib/formProblems";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { checkDetails, closesAtOf, type NewTournamentForm } from "@/lib/newTournament";
import { DURATION_OPTIONS, durationLabel, FORMAT_OPTIONS } from "@/lib/pitchForm";
import { earliestKickOff } from "@/lib/tournaments";
import { ClosingFields } from "./ClosingFields";
import { WizardFooter } from "./WizardFooter";

interface TournamentDetailsStepProps {
  form: NewTournamentForm;
  onChange: (patch: Partial<NewTournamentForm>) => void;
  onCancel: () => void;
  onNext: () => void;
}

const PLACES: { value: TournamentPlaces; label: string }[] = [
  { value: 8, label: "8 Teams, 15 matches" },
  { value: 16, label: "16 Teams, 31 matches" },
];

/** Step 1: what the tournament is, what it costs and wins, and when entries close. */
export function TournamentDetailsStep({ form, onChange, onCancel, onNext }: TournamentDetailsStepProps) {
  const [attempted, setAttempted] = useState(false);
  const summary = useRef<HTMLDivElement>(null);
  const check = checkDetails(form, new Date());
  const problems = attempted && !check.ok ? check.problems : [];
  const closesAt = closesAtOf(form);

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    if (check.ok) return onNext();
    if (check.problems.length > 1) requestAnimationFrame(() => summary.current?.focus());
    else document.getElementById(check.problems[0]!.field)?.focus();
  }

  /** What ties a field to its problem and, when it has one, its help. */
  const invalid = (field: string, help?: string) => {
    const problem = problemFor(problems, field);
    return { "aria-invalid": !!problem, "aria-describedby": [help, problem && `${field}-error`].filter(Boolean).join(" ") || undefined };
  };
  const error = (field: string) => {
    const problem = problemFor(problems, field);
    return problem && <FieldError id={`${field}-error`}>{problem}</FieldError>;
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-8">
      <FormErrorSummary ref={summary} problems={problems} action="continue" />
      <FieldGroup className="max-w-2xl">
        <Field data-invalid={!!problemFor(problems, "tournament-name")}>
          <FieldLabel htmlFor="tournament-name">Name</FieldLabel>
          <Input
            id="tournament-name"
            autoComplete="off"
            value={form.name}
            onChange={(e) => onChange({ name: e.target.value })}
            {...invalid("tournament-name")}
          />
          {error("tournament-name")}
        </Field>

        <div className="grid grid-cols-3 gap-x-3 gap-y-2">
          <Field>
            <FieldLabel htmlFor="tournament-format">Format</FieldLabel>
            <NativeSelect id="tournament-format" className="w-full" value={form.format} onChange={(e) => onChange({ format: e.target.value as MatchFormat })}>
              {FORMAT_OPTIONS.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="tournament-duration">Match length</FieldLabel>
            <NativeSelect
              id="tournament-duration"
              className="w-full"
              value={form.durationMinutes}
              onChange={(e) => onChange({ durationMinutes: Number(e.target.value) })}
            >
              {DURATION_OPTIONS.map((minutes) => (
                <NativeSelectOption key={minutes} value={minutes}>
                  {durationLabel(minutes)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="tournament-places">Places</FieldLabel>
            <NativeSelect
              id="tournament-places"
              className="w-full"
              value={form.places}
              aria-describedby="tournament-places-help"
              onChange={(e) => onChange({ places: Number(e.target.value) as TournamentPlaces })}
            >
              {PLACES.map((option) => (
                <NativeSelectOption key={option.value} value={option.value}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <FieldDescription id="tournament-places-help" className="col-span-3">
            Groups of 4, then a knockout. The draw needs at least {TOURNAMENT_MIN_TEAMS[form.places]} Teams.
          </FieldDescription>
        </div>

        <Field data-invalid={!!problemFor(problems, "tournament-fee")}>
          <FieldLabel htmlFor="tournament-fee">Entry Fee for each Team</FieldLabel>
          <InputGroup className="w-56">
            <InputGroupInput
              id="tournament-fee"
              inputMode="numeric"
              autoComplete="off"
              className="tabular-nums"
              value={form.entryFeeDzd}
              onChange={(e) => onChange({ entryFeeDzd: e.target.value })}
              {...invalid("tournament-fee", "tournament-fee-help")}
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText>DZD</InputGroupText>
            </InputGroupAddon>
          </InputGroup>
          <FieldDescription id="tournament-fee-help">Paid to you at the venue, for all of the Team's matches. Enter 0 when entry is free.</FieldDescription>
          {error("tournament-fee")}
        </Field>

        <Field data-invalid={!!problemFor(problems, "tournament-prize")}>
          <FieldLabel htmlFor="tournament-prize">Prize</FieldLabel>
          <Input
            id="tournament-prize"
            autoComplete="off"
            maxLength={BOOKING_MESSAGE_MAX_LENGTH}
            value={form.prize}
            onChange={(e) => onChange({ prize: e.target.value })}
            {...invalid("tournament-prize", "tournament-prize-help")}
          />
          <FieldDescription id="tournament-prize-help">What the winner gets. You hand it over yourself.</FieldDescription>
          {error("tournament-prize")}
        </Field>

        <Field data-invalid={!!problemFor(problems, "tournament-note")}>
          <div className="flex items-baseline justify-between gap-2">
            <FieldLabel htmlFor="tournament-note">Note for the Teams</FieldLabel>
            <span className="text-xs text-muted-foreground">Optional</span>
          </div>
          <Textarea
            id="tournament-note"
            rows={3}
            maxLength={BOOKING_MESSAGE_MAX_LENGTH}
            value={form.note}
            onChange={(e) => onChange({ note: e.target.value })}
            {...invalid("tournament-note")}
          />
          {error("tournament-note")}
        </Field>

        <ClosingFields
          idPrefix="tournament"
          day={form.closesDay}
          time={form.closesTime}
          problem={problemFor(problems, "tournament-closes-day")}
          onChange={({ day, time }) => onChange({ closesDay: day, closesTime: time })}
          help={
            closesAt
              ? `The first match can start from ${formatAlgiersDateTime(earliestKickOff(closesAt))}, ${TOURNAMENT_ENTRIES_CLOSE_HOURS} hours later.`
              : `The first match starts at least ${TOURNAMENT_ENTRIES_CLOSE_HOURS} hours later.`
          }
        />
      </FieldGroup>

      <WizardFooter>
        <Button type="button" variant="outline" className="h-10" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" className="h-10">
          Next: the schedule
        </Button>
      </WizardFooter>
    </form>
  );
}
