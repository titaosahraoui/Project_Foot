import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { DISPUTE_REASON_MAX } from "@/lib/adminDisputes";

interface DisputeReasonFieldProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/** The 1 to 500 character reason an Admin gives for resolving a dispute, with a character counter. */
export function DisputeReasonField({ id, label, placeholder, value, onChange, disabled }: DisputeReasonFieldProps) {
  return (
    <Field>
      <div className="flex items-baseline justify-between gap-2">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        <span id={`${id}-count`} className="text-xs text-muted-foreground tabular-nums">
          {value.length} / {DISPUTE_REASON_MAX}
        </span>
      </div>
      <Textarea
        id={id}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={DISPUTE_REASON_MAX}
        aria-describedby={`${id}-count`}
      />
    </Field>
  );
}
