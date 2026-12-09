import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { PendingBookingsQueue } from "@/components/bookings/PendingBookingsQueue";

/** Requests: the Booking requests waiting for the Pitch Owner's answer. */
export function RequestsView() {
  return (
    <OwnerShell>
      <PageHeader title="Booking Requests" shortTitle="Requests" />
      <PendingBookingsQueue />
    </OwnerShell>
  );
}
