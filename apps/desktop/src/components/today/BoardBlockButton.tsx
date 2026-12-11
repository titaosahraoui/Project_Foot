import type { BookingDetailDto } from "@footconnect/shared";
import { BOOKING_TONES } from "@/components/bookings/BookingSheetHeader";
import { boardBlockStatus } from "@/lib/bookingPresentation";
import { formatAlgiersTime } from "@/lib/formatTime";
import { BOARD_PX_PER_HOUR, boardOffset, type BoardBlock, type BoardWindow } from "@/lib/todayBoard";
import { cn } from "@/lib/utils";

interface BoardBlockButtonProps {
  block: BoardBlock;
  booking: BookingDetailDto;
  window: BoardWindow;
  now: Date;
  onOpen: (booking: BookingDetailDto) => void;
}

/** One Booking on the board, placed by its time: both Teams and a status line. */
export function BoardBlockButton({ block, booking, window, now, onOpen }: BoardBlockButtonProps) {
  const status = boardBlockStatus(booking, now);
  const { className: toneClass, icon: Icon } = BOOKING_TONES[status.tone];
  const home = booking.challengerTeam?.name ?? "Challenger Team";
  const away = booking.opponentTeam?.name ?? "Opponent Team";
  const height = ((block.endMinute - block.startMinute) / 60) * BOARD_PX_PER_HOUR;
  const label = `${formatAlgiersTime(booking.startAt)} to ${formatAlgiersTime(booking.endAt)}, ${home} v ${away}, ${booking.pitch?.name ?? "Pitch"}, ${status.label}`;

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => onOpen(booking)}
      style={{
        top: boardOffset(block.startMinute, window) + 1,
        height: Math.max(height - 2, 20),
        // A dashed edge says the Booking goes on past the board, such as one that runs past midnight.
        borderTopStyle: block.clippedStart ? "dashed" : undefined,
        borderBottomStyle: block.clippedEnd ? "dashed" : undefined,
      }}
      className={cn(
        "absolute inset-x-1 flex min-h-5 flex-col gap-0.5 overflow-hidden rounded-md border bg-card px-2 py-1 text-left text-xs",
        "transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none",
        toneClass,
        block.clippedStart && "rounded-t-none",
        block.clippedEnd && "rounded-b-none",
      )}
    >
      <span className="truncate font-medium text-foreground">
        {home} v {away}
      </span>
      {height >= 40 && (
        <span className="flex items-center gap-1 truncate">
          <Icon aria-hidden className="size-3 shrink-0" />
          <span className="truncate">{status.label}</span>
        </span>
      )}
    </button>
  );
}
