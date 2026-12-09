import type { OfflinePaymentStatus } from "@footconnect/shared";
import { Badge } from "@/components/ui/badge";

/** Where the offline payment stands: paid at the venue, waived, or still unpaid. */
export function PaymentStatusBadge({ status }: { status?: OfflinePaymentStatus | string }) {
  if (status === "PAID_AT_VENUE") {
    return <Badge className="border-success/30 bg-success/15 font-mono text-success">PAID AT VENUE</Badge>;
  }
  if (status === "WAIVED") {
    return <Badge className="border-waived/30 bg-waived/15 font-mono text-waived">WAIVED</Badge>;
  }
  return <Badge className="border-warning/30 bg-warning/15 font-mono text-warning">UNPAID</Badge>;
}
