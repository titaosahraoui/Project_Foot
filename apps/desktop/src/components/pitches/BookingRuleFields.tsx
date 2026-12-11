import type { BufferMinutes, LeadTimeMinutes } from "@footconnect/shared";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { BUFFER_OPTIONS, LEAD_TIME_OPTIONS } from "@/lib/pitchForm";

interface BookingRuleFieldsProps {
  bufferMinutes: BufferMinutes;
  leadTimeMinutes: LeadTimeMinutes;
  onBufferChange: (minutes: BufferMinutes) => void;
  onLeadTimeChange: (minutes: LeadTimeMinutes) => void;
  /** Prefixes the field ids, so each form's labels point at its own selects. */
  idPrefix: string;
}

/** The Buffer and the Lead Time: shared by New Pitch and the Booking settings tab. */
export function BookingRuleFields({ bufferMinutes, leadTimeMinutes, onBufferChange, onLeadTimeChange, idPrefix }: BookingRuleFieldsProps) {
  return (
    <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Field>
        <FieldLabel htmlFor={`${idPrefix}-buffer`}>Buffer after each Booking</FieldLabel>
        <NativeSelect
          id={`${idPrefix}-buffer`}
          className="w-full"
          value={bufferMinutes}
          onChange={(e) => onBufferChange(Number(e.target.value) as BufferMinutes)}
          aria-describedby={`${idPrefix}-buffer-help`}
        >
          {BUFFER_OPTIONS.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldDescription id={`${idPrefix}-buffer-help`}>Kept free after each Booking for the changeover.</FieldDescription>
      </Field>

      <Field>
        <FieldLabel htmlFor={`${idPrefix}-lead-time`}>Latest booking before kick-off</FieldLabel>
        <NativeSelect
          id={`${idPrefix}-lead-time`}
          className="w-full"
          value={leadTimeMinutes}
          onChange={(e) => onLeadTimeChange(Number(e.target.value) as LeadTimeMinutes)}
          aria-describedby={`${idPrefix}-lead-time-help`}
        >
          {LEAD_TIME_OPTIONS.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <FieldDescription id={`${idPrefix}-lead-time-help`}>The Lead Time: how close to kick-off a Team can still book.</FieldDescription>
      </Field>
    </div>
  );
}
