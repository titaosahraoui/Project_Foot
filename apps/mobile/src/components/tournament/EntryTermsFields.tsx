import { ChoiceSelect, FormField } from "@/components/forms";
import * as React from "react";
import { problemFor, type FieldProblem } from "../../lib/form-problems";
import { timeChoices } from "../../lib/matchmaking-forms";
import { formatClock, formatDate } from "../../lib/time-words";
import { closingDayChoices, latestClosing, type EditableTerms, type EntryTermsValues } from "../../lib/tournament-hosting";
import { TextField } from "./TextField";

/** The Entry Fee, the prize, when entries close and the note: to open entries, and to change them later. */
export function EntryTermsFields({
  values: v,
  onChange,
  can,
  firstKickOff,
  now,
  problems,
  feeHelp,
}: {
  values: EntryTermsValues;
  onChange: (changed: Partial<EntryTermsValues>) => void;
  can: EditableTerms;
  firstKickOff: string;
  now: Date;
  problems: readonly FieldProblem[];
  feeHelp: string;
}) {
  const latest = latestClosing(firstKickOff);
  const closingError = problemFor(problems, "closesAt");
  return (
    <>
      {can.fee ? (
        <>
          <TextField
            label="Entry Fee for each Team, in DZD"
            nativeID="entry-fee"
            description={feeHelp}
            error={problemFor(problems, "entryFee")}
            keyboardType="number-pad"
            value={v.entryFee}
            onChangeText={(entryFee) => onChange({ entryFee })}
          />
          <TextField
            label="Prize"
            nativeID="entry-prize"
            multiline
            placeholder="A trophy and 20,000 DZD for the winner"
            error={problemFor(problems, "prize")}
            value={v.prize}
            onChangeText={(prize) => onChange({ prize })}
          />
        </>
      ) : null}
      {can.closing ? (
        <>
          <FormField label="Entries close on" nativeID="entry-closes-day">
            <ChoiceSelect
              nativeID="entry-closes-day"
              label="Entries close on"
              choices={closingDayChoices(v, firstKickOff, now)}
              value={v.closesDay}
              onChange={(closesDay) => onChange({ closesDay })}
            />
          </FormField>
          <FormField
            label="At"
            nativeID="entry-closes-time"
            description={`Algiers time, at the latest ${formatDate(latest)}, ${formatClock(latest)}: 48 hours before the first match. Then you make the draw.`}
            error={closingError}
          >
            <ChoiceSelect
              nativeID="entry-closes-time"
              label="Entries close at"
              choices={timeChoices()}
              value={v.closesTime}
              onChange={(closesTime) => onChange({ closesTime })}
              invalid={Boolean(closingError)}
            />
          </FormField>
        </>
      ) : null}
      <TextField
        label="Note for the Teams"
        nativeID="entry-note"
        multiline
        optional
        error={problemFor(problems, "note")}
        value={v.note}
        onChangeText={(note) => onChange({ note })}
      />
    </>
  );
}
