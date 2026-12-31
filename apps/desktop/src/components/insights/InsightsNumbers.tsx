import type { Insights } from "@footconnect/shared";
import { NumberTile } from "@/components/layout/NumberTile";
import { Button } from "@/components/ui/button";
import { formatDzd } from "@/lib/formatMoney";
import { changeLabel, hasTournamentMoney, openHoursLabel, periodLabel } from "@/lib/insights";
import { countOf } from "@/lib/tournaments";
import { cn } from "@/lib/utils";
import { showUnpaidBookings } from "./UnpaidBookings";

/** The change from the period before. Nothing when there is nothing to compare with. */
function Change({ value, unit }: { value: number | null | undefined; unit: "percent" | "points" }) {
  const label = changeLabel(value, unit);
  if (!label) return null;
  return <span className={cn("text-sm font-medium tabular-nums", value! > 0 ? "text-success" : value! < 0 ? "text-warning" : "text-muted-foreground")}>{label}</span>;
}

const detail = "text-xs text-muted-foreground tabular-nums";

/** The four numbers with their change, and the money still to come. */
export function InsightsNumbers({ insights, stillToCome }: { insights: Insights; stillToCome: string | null }) {
  const { money, bookings, occupancy, tournaments, comparison } = insights;
  return (
    <section aria-label="The numbers" className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <NumberTile label="Taken" value={formatDzd(money.takenAmountMinor)}>
          <Change value={comparison?.takenPercent} unit="percent" />
          {money.waivedAmountMinor > 0 && <span className={detail}>Waived {formatDzd(money.waivedAmountMinor)}</span>}
        </NumberTile>
        <NumberTile label="Unpaid" value={formatDzd(money.unpaidAmountMinor)}>
          <span className={detail}>
            {money.unpaidCount} {money.unpaidCount === 1 ? "Booking that is over" : "Bookings that are over"}
          </span>
          {money.unpaidCount > 0 && (
            <Button type="button" variant="link" className="h-auto self-start p-0" onClick={showUnpaidBookings}>
              See {money.unpaidCount === 1 ? "it" : "them"}
            </Button>
          )}
        </NumberTile>
        <NumberTile label="Occupancy" value={occupancy.percent === null ? "–" : `${occupancy.percent}%`}>
          <Change value={comparison?.occupancyPoints} unit="points" />
          <span className={detail}>{openHoursLabel(occupancy)}</span>
        </NumberTile>
        <NumberTile label="Bookings" value={bookings.total}>
          <Change value={comparison?.bookingsPercent} unit="percent" />
          <span className={detail}>
            {bookings.footConnect} FootConnect, {bookings.direct} Direct
          </span>
        </NumberTile>
      </div>
      {stillToCome && (
        <p className="text-sm text-foreground tabular-nums">
          {stillToCome}: <span className="font-semibold">{formatDzd(money.stillToComeAmountMinor)}</span>
        </p>
      )}
      {hasTournamentMoney(tournaments) && (
        <p className="text-sm text-foreground tabular-nums">
          Tournaments: <span className="font-semibold">{formatDzd(tournaments.takenAmountMinor)}</span> taken
          {tournaments.unpaidCount > 0 && (
            <>
              , <span className="font-semibold">{formatDzd(tournaments.unpaidAmountMinor)}</span> unpaid in {countOf(tournaments.unpaidCount, "payment")}
            </>
          )}
          .{" "}
          <span className="text-muted-foreground">
            The Entry Fees of yours, and the Price of those a Player hosts. Not added to Taken or Unpaid. Each counts on the day of its tournament&apos;s first match.
          </span>
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        Confirmed and Direct Bookings count, also when the customer didn&apos;t come. Requests waiting for your answer don&apos;t.
        {comparison && ` Changes are from ${periodLabel(comparison)}.`}
      </p>
    </section>
  );
}
