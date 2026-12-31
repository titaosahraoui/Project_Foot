import type { Pitch } from "@footconnect/shared";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { HALF_HOURS, utcIsoToAlgiersLocal } from "@/lib/formatTime";
import { DayInput } from "./DayInput";

/** A Pitch, a day (YYYY-MM-DD, or empty) and a kick-off (HH:mm) in Algiers. */
export interface TypedMatchTime {
  pitchId: string;
  day: string;
  time: string;
}

export function typedMatchTime({ pitchId, startAt }: { pitchId: string; startAt: string }): TypedMatchTime {
  const { dateStr, timeStr } = utcIsoToAlgiersLocal(startAt);
  return { pitchId, day: dateStr, time: timeStr };
}

/** Where the focus goes when the form opens, and when no day is chosen. */
export const MOVE_PITCH_ID = "move-pitch";
export const MOVE_DAY_ID = "move-day";

interface MatchTimeFieldsProps {
  value: TypedMatchTime;
  onChange: (value: TypedMatchTime) => void;
  /** All of the owner's Pitches. */
  pitches: readonly Pick<Pitch, "id" | "name">[];
  /** The form was sent without a day. */
  isDayMissing: boolean;
}

/** Another Pitch, day or kick-off for one match of a tournament. */
export function MatchTimeFields({ value, onChange, pitches, isDayMissing }: MatchTimeFieldsProps) {
  return (
    <>
      <Field>
        <FieldLabel htmlFor={MOVE_PITCH_ID}>Pitch</FieldLabel>
        <NativeSelect id={MOVE_PITCH_ID} className="w-full" value={value.pitchId} onChange={(e) => onChange({ ...value, pitchId: e.target.value })}>
          {pitches.map((pitch) => (
            <NativeSelectOption key={pitch.id} value={pitch.id}>
              {pitch.name}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field data-invalid={isDayMissing}>
          <FieldLabel htmlFor={MOVE_DAY_ID}>Day</FieldLabel>
          <DayInput id={MOVE_DAY_ID} value={value.day} aria-invalid={isDayMissing} aria-describedby="move-day-help" onChange={(day) => onChange({ ...value, day })} />
          {isDayMissing && <FieldError>Choose a day.</FieldError>}
        </Field>
        <Field>
          <FieldLabel htmlFor="move-time">Kick-off</FieldLabel>
          <NativeSelect id="move-time" className="w-full tabular-nums" value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value })}>
            {HALF_HOURS.map((time) => (
              <NativeSelectOption key={time} value={time}>
                {time}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <FieldDescription id="move-day-help">After midnight, choose the next day. Until 06:00 the match still counts with the evening before.</FieldDescription>
    </>
  );
}
