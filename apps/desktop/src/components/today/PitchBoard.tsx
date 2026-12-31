import { useLayoutEffect, useRef, useState } from "react";
import type { BookingDetailDto, DirectBooking, Pitch, PitchAvailabilityRule } from "@footconnect/shared";
import { useBookingPanels } from "@/components/bookings/BookingPanels";
import { BOOKING_TONES } from "@/components/bookings/BookingSheetHeader";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { boardBlockStatus, bookingTitle, type BookingTone } from "@/lib/bookingPresentation";
import { customerLabel, directBlockStatus } from "@/lib/directBookings";
import { pitchLaneDetail } from "@/lib/formatPitch";
import { formatAlgiersTime } from "@/lib/formatTime";
import { BOARD_PX_PER_HOUR, boardBookings, boardOffset, buildTodayBoard, type BoardWindow } from "@/lib/todayBoard";
import { matchStatus, type HostedMatch } from "@/lib/tournamentMatches";
import { useNow } from "@/lib/useNow";
import { BoardBlockButton } from "./BoardBlockButton";
import { BoardFreeTime } from "./BoardFreeTime";
import { TodayList } from "./TodayList";

const LEGEND: readonly { tone: BookingTone; label: string }[] = [
  { tone: "confirmed", label: "Confirmed" },
  { tone: "waiting", label: "Waiting for you" },
  { tone: "playing", label: "Playing now" },
  { tone: "played", label: "Played" },
  { tone: "direct", label: "Direct" },
  { tone: "tournament", label: "Tournament" },
];

/** Where the focus goes when a match has moved to another day. */
const HEADING_ID = "pitch-board-heading";

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (minute: number) => `${pad(Math.floor(minute / 60) % 24)}:${pad(minute % 60)}`;

/** The parts of the window outside a lane's Operating Hours. */
function closedSpans(open: readonly { startMinute: number; endMinute: number }[], window: BoardWindow) {
  const spans: { startMinute: number; endMinute: number }[] = [];
  let cursor = window.startMinute;
  for (const span of open) {
    const start = Math.max(span.startMinute, window.startMinute);
    const end = Math.min(span.endMinute, window.endMinute);
    if (start > cursor) spans.push({ startMinute: cursor, endMinute: start });
    cursor = Math.max(cursor, end);
  }
  if (cursor < window.endMinute) spans.push({ startMinute: cursor, endMinute: window.endMinute });
  return spans;
}

// Closed hours are hatched in the muted token colour.
const HATCH = "bg-[repeating-linear-gradient(135deg,var(--color-muted)_0_6px,transparent_6px_12px)]";

interface PitchBoardProps {
  dateStr: string;
  pitches: readonly Pick<Pitch, "id" | "name" | "supportedFormats" | "surface">[];
  /** Each Pitch's Operating Hours, in `pitches` order; null for a Pitch whose hours failed to load. */
  rules: readonly (readonly PitchAvailabilityRule[] | null)[];
  bookings: readonly BookingDetailDto[];
  directBookings: readonly DirectBooking[];
  tournamentMatches: readonly HostedMatch[];
  onOpen: (booking: BookingDetailDto) => void;
}

/** Today's Bookings, Direct Bookings and tournament matches on one lane per Pitch over its Operating Hours, with a list view. */
export function PitchBoard({ dateStr, pitches, rules, bookings, directBookings, tournamentMatches, onOpen }: PitchBoardProps) {
  const now = useNow();
  const { hasDirectBookings, newBooking, openDirectBooking, openTournamentMatch } = useBookingPanels();
  const openMatch = ({ tournament, match }: HostedMatch) => openTournamentMatch(tournament, match.id, HEADING_ID);
  const board = buildTodayBoard({
    dateStr,
    now,
    pitches: pitches.map((p, i) => ({ id: p.id, rules: rules[i] ?? null })),
    bookings: [...bookings, ...directBookings, ...tournamentMatches],
  });
  const listed = boardBookings(bookings);
  // A customer who didn't come has no time on the board, but the owner may still settle the price.
  const listedDirect = directBookings.filter((b) => b.status !== "CANCELLED");
  const [view, setView] = useState<"board" | "list">("board");
  const scroller = useRef<HTMLDivElement>(null);
  const { window } = board;
  const height = ((window.endMinute - window.startMinute) / 60) * BOARD_PX_PER_HOUR;
  const blockItems = new Map(
    [
      ...bookings.map((b) => ({ ...b, title: bookingTitle(b), status: boardBlockStatus(b, now), isWeekly: false, open: () => onOpen(b) })),
      ...directBookings.map((b) => ({ ...b, title: customerLabel(b), status: directBlockStatus(b, now), isWeekly: !!b.weeklyBookingId, open: () => openDirectBooking(b) })),
      ...tournamentMatches.map((m) => ({ ...m, status: matchStatus(m.match, now), isWeekly: false, open: () => openMatch(m) })),
    ].map((item) => [item.id, item]),
  );
  const pitchName = (id: string) => pitches.find((p) => p.id === id)?.name ?? "Pitch";
  const hours = Array.from({ length: (window.endMinute - window.startMinute) / 60 + 1 }, (_, i) => window.startMinute + i * 60);
  const blocking = board.lanes.some((lane) => lane.blocks.length > 0);

  // On first show, scroll so the now line sits 64 px below the top.
  const nowMinute = board.nowMinute;
  useLayoutEffect(() => {
    if (view === "board" && scroller.current && nowMinute !== null) {
      scroller.current.scrollTop = Math.max(0, boardOffset(nowMinute, window) - 64);
    }
    // Only when the board appears, not on every minute tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  return (
    <section aria-labelledby={HEADING_ID} className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 id={HEADING_ID} tabIndex={-1} className="text-base font-semibold text-foreground outline-none">
            Pitches today
          </h2>
          <ul aria-label="Legend" className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            {LEGEND.filter(({ tone }) => tone !== "tournament" || tournamentMatches.length > 0).map(({ tone, label }) => {
              const { className, icon: Icon } = BOOKING_TONES[tone];
              return (
                <li key={tone} className="flex items-center gap-1">
                  <span className={`flex size-4 items-center justify-center rounded border ${className}`}>
                    <Icon aria-hidden className="size-3" />
                  </span>
                  {label}
                </li>
              );
            })}
          </ul>
        </div>
        <ToggleGroup
          variant="outline"
          aria-label="View"
          value={[view]}
          onValueChange={(group) => {
            const next = group[0] as "board" | "list" | undefined;
            if (next) setView(next);
          }}
        >
          <ToggleGroupItem value="board" className="h-8 px-3 aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground">
            Board
          </ToggleGroupItem>
          <ToggleGroupItem value="list" className="h-8 px-3 aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground">
            List
          </ToggleGroupItem>
        </ToggleGroup>
      </div>

      {!blocking && <p className="text-sm text-muted-foreground">No Bookings today</p>}

      {view === "list" ? (
        listed.length + listedDirect.length + tournamentMatches.length > 0 && (
          <TodayList
            bookings={listed}
            directBookings={listedDirect}
            tournamentMatches={tournamentMatches}
            pitchName={pitchName}
            now={now}
            onOpen={onOpen}
            onOpenDirect={openDirectBooking}
            onOpenMatch={openMatch}
          />
        )
      ) : (
        <div ref={scroller} className="max-h-[480px] overflow-auto rounded-lg border border-border">
          <div className="relative flex min-w-max w-full">
            {/* The time gutter: one label per hour. */}
            <div className="sticky left-0 z-20 w-14 shrink-0 border-r border-border bg-card">
              <div className="sticky top-0 z-10 h-14 border-b border-border bg-card" />
              <div className="relative" style={{ height }} aria-hidden>
                {hours.map((minute) => (
                  <span key={minute} className="absolute right-2 -translate-y-1/2 text-xs text-muted-foreground tabular-nums" style={{ top: boardOffset(minute, window) }}>
                    {hhmm(minute)}
                  </span>
                ))}
              </div>
            </div>

            {board.lanes.map((lane) => {
              const pitch = pitches.find((p) => p.id === lane.pitchId);
              const closedToday = lane.open.length === 0;
              const hoursText = lane.hoursUnknown ? "Operating Hours not loaded" : closedToday ? "Closed today" : lane.open.map((s) => `Open ${hhmm(s.startMinute)} to ${hhmm(s.endMinute)}`).join(", ");
              return (
                <div key={lane.pitchId} className="min-w-44 flex-1 border-r border-border last:border-r-0">
                  <div className="sticky top-0 z-10 flex h-14 flex-col justify-center border-b border-border bg-card px-2">
                    <span className="truncate text-sm font-medium text-foreground">{pitch?.name ?? "Pitch"}</span>
                    <span className="truncate text-xs text-muted-foreground">{pitch ? pitchLaneDetail(pitch) : ""}</span>
                    {lane.hoursUnknown ? <span className="truncate text-xs text-warning">{hoursText}</span> : <span className="sr-only">{hoursText}</span>}
                  </div>
                  <div className="relative" style={{ height }}>
                    {hours.slice(1, -1).map((minute) => (
                      <div key={minute} aria-hidden className="absolute inset-x-0 border-t border-border/60" style={{ top: boardOffset(minute, window) }} />
                    ))}
                    {closedSpans(lane.open, window).map((span) => (
                      <div
                        key={span.startMinute}
                        aria-hidden
                        className={`absolute inset-x-0 ${HATCH}`}
                        style={{ top: boardOffset(span.startMinute, window), height: boardOffset(span.endMinute, window) - boardOffset(span.startMinute, window) }}
                      />
                    ))}
                    {closedToday && (
                      <span aria-hidden className="absolute inset-x-0 top-2 text-center text-xs text-muted-foreground">
                        Closed today
                      </span>
                    )}
                    {hasDirectBookings && (
                      <BoardFreeTime
                        pitchName={pitchName(lane.pitchId)}
                        dateStr={dateStr}
                        window={window}
                        onAdd={(startAt) => newBooking({ pitchId: lane.pitchId, startAt })}
                      />
                    )}
                    {lane.blocks.map((block) => {
                      const item = blockItems.get(block.bookingId);
                      return (
                        item && (
                          <BoardBlockButton
                            key={item.id}
                            block={block}
                            title={item.title}
                            status={item.status}
                            isWeekly={item.isWeekly}
                            label={`${formatAlgiersTime(item.startAt)} to ${formatAlgiersTime(item.endAt)}, ${item.title}, ${pitchName(lane.pitchId)}, ${item.status.label}${item.isWeekly ? ", repeats every week" : ""}`}
                            window={window}
                            onOpen={item.open}
                          />
                        )
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {/* 56 px: the lane headers above the hours. */}
            {nowMinute !== null && <NowLine top={boardOffset(nowMinute, window) + 56} label={hhmm(nowMinute)} />}
          </div>
        </div>
      )}
    </section>
  );
}

/** The lime line at the current time, across every lane. */
function NowLine({ top, label }: { top: number; label: string }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 z-30 border-t-2 border-primary" style={{ top: top - 1 }}>
      <span className="absolute top-0 left-1 -translate-y-1/2 rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground tabular-nums">
        {label}
      </span>
    </div>
  );
}
