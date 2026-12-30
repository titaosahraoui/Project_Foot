import type { OfflinePaymentStatus } from "@footconnect/shared";
import { PaymentToggle } from "./PaymentToggle";

interface BookingPaymentToggleProps {
  value: OfflinePaymentStatus;
  disabled: boolean;
  onChange: (next: OfflinePaymentStatus) => void;
}

/** The payment taken at the desk: not paid yet, paid or waived. */
export function BookingPaymentToggle(props: BookingPaymentToggleProps) {
  return (
    <section aria-labelledby="booking-payment-heading" className="space-y-2">
      <h3 id="booking-payment-heading" className="text-sm font-semibold text-foreground">
        Payment
      </h3>
      <PaymentToggle {...props} aria-labelledby="booking-payment-heading" />
      <p className="text-xs text-muted-foreground">Paid at the desk. You can change this later.</p>
    </section>
  );
}
