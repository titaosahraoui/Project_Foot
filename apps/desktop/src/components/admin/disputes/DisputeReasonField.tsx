import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DISPUTE_REASON_MAX } from "@/lib/adminDisputes";
import { cn } from "@/lib/utils";

interface DisputeReasonFieldProps {
  id: string;
  label: string;
  labelClassName?: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  showCounter?: boolean;
}

/** Shared 1–500 character adjudication reason textarea across both Admin dispute screens. */
export function DisputeReasonField({
  id,
  label,
  labelClassName,
  placeholder,
  value,
  onChange,
  disabled,
  showCounter = false,
}: DisputeReasonFieldProps) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={cn("font-mono text-xs text-muted-foreground uppercase", labelClassName)}>
        {label}
      </Label>
      <Textarea
        id={id}
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={DISPUTE_REASON_MAX}
        className="bg-background font-mono text-xs"
      />
      {showCounter && (
        <div className="text-right font-mono text-[11px] text-muted-foreground">
          {value.length} / {DISPUTE_REASON_MAX}
        </div>
      )}
    </div>
  );
}
