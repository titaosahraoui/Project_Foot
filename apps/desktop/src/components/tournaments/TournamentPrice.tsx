import type { OfflinePaymentStatus, TournamentPrice as Price } from "@footconnect/shared";
import { PaymentToggle } from "@/components/bookings/PaymentToggle";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/formatMoney";
import { useTournamentCommand } from "./useTournamentCommand";

/** What the Player who hosts pays for the Pitches, and whether they have. */
export function TournamentPrice({ tournamentId, price }: { tournamentId: string; price: Price }) {
  const payment = useTournamentCommand<OfflinePaymentStatus>({
    run: (paymentStatus) => api.updateTournamentPricePayment(tournamentId, { paymentStatus }),
    success: "The Price is updated.",
  });
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <span>{formatDzd(price.amountMinor)}</span>
        <PaymentToggle
          aria-label="Price"
          // Shows the choice while it saves.
          value={payment.isPending ? payment.variables : price.paymentStatus}
          onChange={(next) => !payment.isPending && payment.mutate(next)}
        />
      </div>
      {payment.isError && (
        <p role="alert" className="text-destructive">
          {payment.error.message || "This could not be saved. Try again."}
        </p>
      )}
    </div>
  );
}
