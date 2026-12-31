import { Field, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { DURATION_OPTIONS, durationLabel } from "@/lib/pitchForm";

/** How long every match of the tournament is. */
export function MatchLengthField({ value, onChange, className }: { value: number; onChange: (minutes: number) => void; className?: string }) {
  return (
    <Field className={className}>
      <FieldLabel htmlFor="tournament-duration">Match length</FieldLabel>
      <NativeSelect id="tournament-duration" className="w-full" value={value} onChange={(e) => onChange(Number(e.target.value))}>
        {DURATION_OPTIONS.map((minutes) => (
          <NativeSelectOption key={minutes} value={minutes}>
            {durationLabel(minutes)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}
