import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BookingDetailDto, BookingDto, ViewerActionQueueResponse } from "@footconnect/shared";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { responseCountdown, sortByResponseDeadline } from "@/lib/bookingPresentation";
import { formatDzd } from "@/lib/formatMoney";
import { getFormatBadge, getSurfaceLabel } from "@/lib/formatPitch";
import { formatAlgiersDate, formatAlgiersTime } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { TeamReliabilityBadge } from "@/components/teams/TeamReliabilityBadge";
import { BookingDetailModal } from "./BookingDetailModal";
import { useBookingCommands } from "./useBookingCommands";

type QueueBooking = BookingDto | BookingDetailDto;

/** Every Booking request waiting for the Pitch Owner, most urgent deadline first. */
export function PendingBookingsQueue() {
  const commands = useBookingCommands();
  const [selected, setSelected] = useState<{ booking: QueueBooking; declineFirst: boolean } | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.ownerBookings({ status: "PENDING_OWNER_CONFIRMATION" }),
    queryFn: () => api.getOwnerBookings({ status: "PENDING_OWNER_CONFIRMATION", page: 1, pageSize: 50 }),
  });

  // The count comes from the action queue, the same source as the navigation badge.
  const { data: actionQueue } = useQuery<ViewerActionQueueResponse>({
    queryKey: queryKeys.viewerActionQueue(),
    queryFn: () => api.getViewerActionQueue(),
  });
  const pendingCount = actionQueue?.ownerConfirmationsPending?.length ?? 0;

  const items = sortByResponseDeadline((data?.items ?? []) as QueueBooking[]);
  const now = new Date();

  return (
    <div className="space-y-6 p-4 md:p-8">
      <div className="border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs font-semibold tracking-wider text-primary uppercase">Booking Queue</span>
          {pendingCount > 0 && <Badge className="font-mono">{pendingCount} PENDING</Badge>}
        </div>
        <h2 className="mt-1 font-heading text-2xl font-bold text-foreground uppercase">Pitch Booking Requests</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Review incoming match challenge requests ordered by confirmation deadline.</p>
      </div>

      {commands.success && (
        <div role="status" className="flex items-center justify-between rounded-lg border border-success/30 bg-success/10 p-3 text-xs text-success">
          <span>{commands.success}</span>
          <Button type="button" variant="ghost" size="xs" aria-label="Dismiss message" onClick={commands.clearMessages}>
            ✕
          </Button>
        </div>
      )}
      {commands.error && (
        <div role="alert" className="flex items-center justify-between rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          <span>{commands.error}</span>
          <Button type="button" variant="ghost" size="xs" aria-label="Dismiss message" onClick={commands.clearMessages}>
            ✕
          </Button>
        </div>
      )}

      {isLoading ? (
        <p className="py-12 text-center font-mono text-xs text-muted-foreground">Loading booking requests…</p>
      ) : isError ? (
        <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center text-sm text-destructive">
          <p>Booking requests could not be loaded.</p>
          <Button type="button" variant="outline" onClick={() => void refetch()}>
            Retry Request
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border p-10 text-center">
          <h3 className="font-heading text-lg font-bold text-foreground">No Pending Booking Requests</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-muted-foreground">
            All caught up! When Team Captains request a Pitch slot for a match challenge, their requests will appear here sorted by response deadline.
          </p>
        </div>
      ) : (
        <ul className="space-y-4">
          {items.map((booking) => {
            const detail = "pitch" in booking ? (booking as BookingDetailDto) : null;
            const countdown = responseCountdown(booking.ownerResponseDeadline, now);
            const canConfirm = Boolean(detail?.viewerPermissions?.canConfirm);
            const canDecline = Boolean(detail?.viewerPermissions?.canDecline);
            const toneClass =
              countdown.tone === "expired"
                ? "border-destructive/30 bg-destructive/20 text-destructive"
                : countdown.tone === "urgent"
                  ? "border-warning/30 bg-warning/20 text-warning"
                  : "border-primary/30 bg-primary/20 text-primary";

            return (
              <li key={booking.id} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                  <div className="flex items-center gap-2">
                    <span className="font-heading text-lg font-bold text-foreground">{detail?.pitch?.name ?? "Pitch"}</span>
                    {detail?.pitch?.surface && (
                      <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{getSurfaceLabel(detail.pitch.surface)}</span>
                    )}
                  </div>
                  <span className={`rounded-full border px-2.5 py-1 font-mono text-xs font-bold ${toneClass}`}>{countdown.label}</span>
                </div>

                <div className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background p-3.5 sm:flex-row sm:items-center">
                  <div className="flex flex-1 items-center gap-2">
                    <span className="font-heading text-sm font-bold text-foreground sm:text-base">{detail?.challengerTeam?.name ?? "Challenger Team"}</span>
                    <TeamReliabilityBadge teamId={booking.challengerTeamId} />
                  </div>
                  <span className="px-2 text-center font-mono text-xs text-muted-foreground">VS</span>
                  <div className="flex flex-1 items-center gap-2 sm:justify-end">
                    <span className="font-heading text-sm font-bold text-foreground sm:text-base">{detail?.opponentTeam?.name ?? "Opponent Team"}</span>
                    <TeamReliabilityBadge teamId={booking.opponentTeamId} />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
                  <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      {formatAlgiersDate(booking.startAt)} · {formatAlgiersTime(booking.startAt)} – {formatAlgiersTime(booking.endAt)}
                    </span>
                    <span className="rounded border border-border bg-muted px-2 py-0.5">
                      Format: <strong className="text-foreground">{getFormatBadge(booking.format)}</strong>
                    </span>
                    {booking.durationMinutes && (
                      <span className="rounded border border-border bg-muted px-2 py-0.5">
                        Duration: <strong className="text-foreground">{booking.durationMinutes} min</strong>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-primary">{formatDzd(booking.priceAmountMinor)}</span>
                    <span className="rounded bg-success/10 px-1.5 py-0.5 text-success">Pay at Pitch</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
                  <Button type="button" variant="outline" onClick={() => setSelected({ booking, declineFirst: false })}>
                    Review Request Details
                  </Button>
                  {(canConfirm || canDecline) && (
                    <div className="flex items-center gap-2">
                      {canDecline && (
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={commands.isProcessing}
                          onClick={() => setSelected({ booking, declineFirst: true })}
                        >
                          Decline
                        </Button>
                      )}
                      {canConfirm && (
                        <Button
                          type="button"
                          disabled={commands.isProcessing || countdown.isExpired}
                          onClick={() => void commands.confirm(booking.id)}
                        >
                          {commands.isProcessing ? "Confirming…" : "Confirm"}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {selected && (
        <BookingDetailModal
          key={selected.booking.id}
          bookingId={selected.booking.id}
          initialBooking={selected.booking}
          open
          initialDeclineOpen={selected.declineFirst}
          onClose={() => {
            setSelected(null);
            void refetch();
          }}
        />
      )}
    </div>
  );
}
