import React from "react";
import type { OfflinePaymentStatus } from "@footconnect/shared";

export function PaymentStatusBadge({
  status,
}: {
  status?: OfflinePaymentStatus | string;
}) {
  switch (status) {
    case "PAID_AT_VENUE":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-success/15 text-success border border-success/30">
          <span className="w-1.5 h-1.5 rounded-full bg-success" />
          PAID AT VENUE
        </span>
      );
    case "WAIVED":
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-waived/15 text-waived border border-waived/30">
          WAIVED
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-warning/15 text-warning border border-warning/30">
          <span className="w-1.5 h-1.5 rounded-full bg-warning" />
          UNPAID
        </span>
      );
  }
}
