import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { HALF_HOURS } from "@/lib/formatTime";
import { DayInput } from "./DayInput";

interface ClosingFieldsProps {
  idPrefix: string;
  /** YYYY-MM-DD and HH:mm, in Algiers. */
  day: string;
  time: string;
  onChange: (next: { day: string; time: string }) => void;
  problem?: string;
  help: string;
}

/** The day and time entries close: for a new tournament, and to move the closing date of one. */
export function ClosingFields({ idPrefix, day, time, onChange, problem, help }: ClosingFieldsProps) {
  const id = `${idPrefix}-closes-day`;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-3">
        <Field className="w-44" data-invalid={!!problem}>
          <FieldLabel htmlFor={id}>Entries close</FieldLabel>
          <DayInput
            id={id}
            value={day}
            aria-invalid={!!problem}
            aria-describedby={problem ? `${id}-help ${id}-error` : `${id}-help`}
            onChange={(next) => onChange({ day: next, time })}
          />
        </Field>
        <Field className="w-28">
          <FieldLabel htmlFor={`${idPrefix}-closes-time`}>Time</FieldLabel>
          <NativeSelect
            id={`${idPrefix}-closes-time`}
            className="w-full tabular-nums"
            value={time}
            onChange={(e) => onChange({ day, time: e.target.value })}
          >
            {!HALF_HOURS.includes(time) && <NativeSelectOption value={time}>{time}</NativeSelectOption>}
            {HALF_HOURS.map((option) => (
              <NativeSelectOption key={option} value={option}>
                {option}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      </div>
      <FieldDescription id={`${id}-help`}>{help}</FieldDescription>
      {problem && <FieldError id={`${id}-error`}>{problem}</FieldError>}
    </div>
  );
}
