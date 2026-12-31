import { BOOKING_TONES } from "@/components/bookings/BookingSheetHeader";
import { WeeklyIcon } from "@/components/bookings/WeeklyIcon";
import type { BookingTone } from "@/lib/bookingPresentation";
import { BOARD_PX_PER_HOUR, boardOffset, type BoardBlock, type BoardWindow } from "@/lib/todayBoard";
import { cn } from "@/lib/utils";

interface BoardBlockButtonProps {
  block: BoardBlock;
  /** Both Teams, a Direct Booking's customer, or a tournament match's name. */
  title: string;
  status: { label: string; tone: BookingTone };
  /** A date of a Weekly Booking. `label` says so too. */
  isWeekly: boolean;
  /** The whole block in a sentence, for the tooltip and screen readers. */
  label: string;
  window: BoardWindow;
  onOpen: () => void;
}

/** What a 30-minute block still says, because the colour alone must not say it isn't an ordinary Booking. */
const SHORT_WORDS: Partial<Record<BookingTone, { word: string; className: string }>> = {
  direct: { word: "Direct", className: "text-info" },
  tournament: { word: "Tournament", className: "text-tournament" },
};

/** One Booking, Direct Booking or tournament match on the board, placed by its time: who it is for and a status line. */
export function BoardBlockButton({ block, title, status, isWeekly, label, window, onOpen }: BoardBlockButtonProps) {
  const { className: toneClass, icon: Icon } = BOOKING_TONES[status.tone];
  const height = ((block.endMinute - block.startMinute) / 60) * BOARD_PX_PER_HOUR;
  const hasStatusLine = height >= 40;
  const short = hasStatusLine ? undefined : SHORT_WORDS[status.tone];

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onOpen}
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
      <span className="flex max-w-full items-baseline gap-1.5 font-medium text-foreground">
        <span className="truncate">{title}</span>
        {isWeekly && <WeeklyIcon className="size-3 self-center text-info" />}
        {short && <span className={cn("shrink-0 font-normal", short.className)}>{short.word}</span>}
      </span>
      {hasStatusLine && (
        <span className="flex max-w-full items-center gap-1">
          <Icon aria-hidden className="size-3 shrink-0" />
          <span className="truncate">{status.label}</span>
        </span>
      )}
    </button>
  );
}
