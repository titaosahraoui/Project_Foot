import type { OfflinePaymentStatus } from "@footconnect/shared";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PAYMENT_LABELS } from "@/lib/bookingPresentation";

const ORDER: readonly OfflinePaymentStatus[] = ["UNPAID", "PAID_AT_VENUE", "WAIVED"];

interface PaymentToggleProps {
  value: OfflinePaymentStatus;
  onChange: (next: OfflinePaymentStatus) => void;
  disabled?: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

/** Not paid yet, paid or waived: pressing another one is also how a mistake is undone. */
export function PaymentToggle({ value, onChange, ...props }: PaymentToggleProps) {
  return (
    <ToggleGroup
      variant="outline"
      {...props}
      value={[value]}
      onValueChange={(group) => {
        const next = group[0] as OfflinePaymentStatus | undefined;
        // Pressing the current choice again leaves it as it is.
        if (next && next !== value) onChange(next);
      }}
    >
      {ORDER.map((status) => (
        <ToggleGroupItem key={status} value={status} className="h-8 px-3 aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground">
          {PAYMENT_LABELS[status]}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
