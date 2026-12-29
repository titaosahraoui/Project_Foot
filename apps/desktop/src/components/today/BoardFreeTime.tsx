import { useState, type MouseEvent } from "react";
import { formatAlgiersTime } from "@/lib/formatTime";
import { algiersMinuteOfDay, boardOffset, boardStartAt, BOARD_PX_PER_HOUR, type BoardWindow } from "@/lib/todayBoard";

interface BoardFreeTimeProps {
  pitchName: string;
  dateStr: string;
  window: BoardWindow;
  /** Without a time when it was pressed with the keyboard, which points at none. */
  onAdd: (startAt?: string) => void;
}

/** A lane's free time, under its Bookings: a click adds a booking at the half-hour under the pointer. */
export function BoardFreeTime({ pitchName, dateStr, window, onAdd }: BoardFreeTimeProps) {
  const [hovered, setHovered] = useState<string | null>(null);
  const startAtOf = (event: MouseEvent<HTMLButtonElement>) =>
    boardStartAt(event.clientY - event.currentTarget.getBoundingClientRect().top, window, dateStr);

  return (
    <button
      type="button"
      aria-label={`New booking on ${pitchName}`}
      onMouseMove={(event) => setHovered(startAtOf(event))}
      onMouseLeave={() => setHovered(null)}
      onClick={(event) => onAdd(event.detail === 0 ? undefined : startAtOf(event))}
      className="absolute inset-0 cursor-pointer focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
    >
      {hovered && (
        <span
          aria-hidden
          className="absolute inset-x-1 flex items-center rounded-md border border-dashed border-info/60 bg-info/10 px-2 text-xs text-foreground tabular-nums"
          style={{ top: boardOffset(algiersMinuteOfDay(hovered, dateStr), window) + 1, height: BOARD_PX_PER_HOUR / 2 - 2 }}
        >
          + {formatAlgiersTime(hovered)}
        </span>
      )}
    </button>
  );
}
