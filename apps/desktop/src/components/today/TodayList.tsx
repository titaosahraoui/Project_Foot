import type { BookingDetailDto, DirectBooking } from "@footconnect/shared";
import { BookingStatusBadge } from "@/components/bookings/BookingSheetHeader";
import { WeeklyIcon } from "@/components/bookings/WeeklyIcon";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { bookingStatus, bookingTitle, PAYMENT_LABELS } from "@/lib/bookingPresentation";
import { customerLabel, directBookingStatus } from "@/lib/directBookings";
import { formatAlgiersTime } from "@/lib/formatTime";

interface TodayListProps {
  bookings: readonly BookingDetailDto[];
  directBookings: readonly DirectBooking[];
  pitchName: (pitchId: string) => string;
  now: Date;
  onOpen: (booking: BookingDetailDto) => void;
  onOpenDirect: (booking: DirectBooking) => void;
}

/** The board's Bookings and Direct Bookings as a table, for keyboard and screen reader users and for many Pitches. */
export function TodayList({ bookings, directBookings, pitchName, now, onOpen, onOpenDirect }: TodayListProps) {
  const rows = [
    ...bookings.map((b) => ({ ...b, title: bookingTitle(b), isWeekly: false, badge: bookingStatus(b, now), open: () => onOpen(b) })),
    ...directBookings.map((b) => ({ ...b, title: customerLabel(b), isWeekly: b.weeklyBookingId !== null, badge: directBookingStatus(b, now), open: () => onOpenDirect(b) })),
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
            <TableCell className="whitespace-normal">{PAYMENT_LABELS[row.paymentStatus]}</TableCell>
            <TableCell>
              <BookingStatusBadge {...row.badge} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
