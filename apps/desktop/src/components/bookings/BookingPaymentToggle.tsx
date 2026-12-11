import type { OfflinePaymentStatus } from "@footconnect/shared";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { PAYMENT_LABELS } from "@/lib/bookingPresentation";

const ORDER: readonly OfflinePaymentStatus[] = ["UNPAID", "PAID_AT_VENUE", "WAIVED"];

interface BookingPaymentToggleProps {
  value: OfflinePaymentStatus;
  disabled: boolean;
  onChange: (next: OfflinePaymentStatus) => void;
}

/** The payment taken at the desk: not paid yet, paid or waived. */
export function BookingPaymentToggle({ value, disabled, onChange }: BookingPaymentToggleProps) {
  return (
    <section aria-labelledby="booking-payment-heading" className="space-y-2">
      <h3 id="booking-payment-heading" className="text-sm font-semibold text-foreground">
        Payment
      </h3>
      <ToggleGroup
        variant="outline"
        aria-labelledby="booking-payment-heading"
        value={[value]}
        disabled={disabled}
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
      <p className="text-xs text-muted-foreground">Paid at the desk. You can change this later.</p>
    </section>
  );
}
