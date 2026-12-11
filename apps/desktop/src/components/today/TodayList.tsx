import type { BookingDetailDto } from "@footconnect/shared";
import { BookingStatusBadge } from "@/components/bookings/BookingSheetHeader";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { bookingStatus, PAYMENT_LABELS } from "@/lib/bookingPresentation";
import { formatAlgiersTime } from "@/lib/formatTime";

interface TodayListProps {
  bookings: readonly BookingDetailDto[];
  now: Date;
  onOpen: (booking: BookingDetailDto) => void;
}

/** The board's Bookings as a table, for keyboard and screen reader users and for many Pitches. */
export function TodayList({ bookings, now, onOpen }: TodayListProps) {
  const rows = [...bookings].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Time</TableHead>
          <TableHead>Match</TableHead>
          <TableHead>Pitch</TableHead>
          <TableHead>Payment</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((booking) => (
          <TableRow key={booking.id}>
            <TableCell className="tabular-nums">
              {formatAlgiersTime(booking.startAt)} to {formatAlgiersTime(booking.endAt)}
            </TableCell>
            <TableCell>
              <Button type="button" variant="link" className="h-8 px-0" onClick={() => onOpen(booking)}>
                {booking.challengerTeam?.name ?? "Challenger Team"} v {booking.opponentTeam?.name ?? "Opponent Team"}
              </Button>
            </TableCell>
            <TableCell>{booking.pitch?.name ?? "Pitch"}</TableCell>
            <TableCell>{PAYMENT_LABELS[booking.paymentStatus]}</TableCell>
            <TableCell>
              <BookingStatusBadge {...bookingStatus(booking, now)} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
