import { OwnerShell } from "@/components/layout/OwnerShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { PendingBookingsQueue } from "@/components/bookings/PendingBookingsQueue";
import { TournamentProposals } from "@/components/tournaments/TournamentProposals";

/** Requests: the tournament proposals and the Booking requests waiting for the Pitch Owner's answer. */
export function RequestsView() {
  return (
    <OwnerShell>
      <PageHeader title="Requests" />
      <TournamentProposals />
      <PendingBookingsQueue />
    </OwnerShell>
  );
}
