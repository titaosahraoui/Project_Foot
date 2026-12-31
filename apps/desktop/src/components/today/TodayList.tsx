import type { BookingDetailDto, DirectBooking } from "@footconnect/shared";
import { BookingStatusBadge } from "@/components/bookings/BookingSheetHeader";
import { WeeklyIcon } from "@/components/bookings/WeeklyIcon";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { bookingStatus, bookingTitle, PAYMENT_LABELS } from "@/lib/bookingPresentation";
import { customerLabel, directBookingStatus } from "@/lib/directBookings";
import { formatAlgiersTime } from "@/lib/formatTime";
import { matchStatus, type HostedMatch } from "@/lib/tournamentMatches";

interface TodayListProps {
  bookings: readonly BookingDetailDto[];
  directBookings: readonly DirectBooking[];
  tournamentMatches: readonly HostedMatch[];
  pitchName: (pitchId: string) => string;
  now: Date;
  onOpen: (booking: BookingDetailDto) => void;
  onOpenDirect: (booking: DirectBooking) => void;
  onOpenMatch: (match: HostedMatch) => void;
}

/** The board's Bookings, Direct Bookings and tournament matches as a table, for keyboard and screen reader users and for many Pitches. */
export function TodayList({ bookings, directBookings, tournamentMatches, pitchName, now, onOpen, onOpenDirect, onOpenMatch }: TodayListProps) {
  const rows = [
    ...bookings.map((b) => ({ ...b, title: bookingTitle(b), payment: PAYMENT_LABELS[b.paymentStatus], isWeekly: false, badge: bookingStatus(b, now), open: () => onOpen(b) })),
    ...directBookings.map((b) => ({ ...b, title: customerLabel(b), payment: PAYMENT_LABELS[b.paymentStatus], isWeekly: b.weeklyBookingId !== null, badge: directBookingStatus(b, now), open: () => onOpenDirect(b) })),
    // Its Teams pay an Entry Fee, on the tournament's page.
    ...tournamentMatches.map((m) => ({ ...m, payment: "None", isWeekly: false, badge: matchStatus(m.match, now), open: () => onOpenMatch(m) })),
  ].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Time</TableHead>
          <TableHead>Match or customer</TableHead>
          <TableHead>Pitch</TableHead>
          <TableHead>Payment</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.id}>
            <TableCell className="whitespace-normal tabular-nums">
              {formatAlgiersTime(row.startAt)} to {formatAlgiersTime(row.endAt)}
            </TableCell>
            <TableCell className="whitespace-normal">
              <Button type="button" variant="link" className="h-auto min-h-8 px-0 text-left whitespace-normal" onClick={row.open}>
                {row.title}
              </Button>
              {row.isWeekly && <WeeklyIcon className="ml-1.5 size-3.5 align-middle text-info" />}
            </TableCell>
            <TableCell className="whitespace-normal">{pitchName(row.pitchId)}</TableCell>
            <TableCell className="whitespace-normal">{row.payment}</TableCell>
            <TableCell>
              <BookingStatusBadge {...row.badge} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
