import { useState, type FormEvent } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BookingDetailDto, BookingDto, MatchResultViewerState, OfflinePaymentStatus } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import { formatDzd } from "@/lib/formatMoney";
import { gameOptionLabel, getSurfaceLabel } from "@/lib/formatPitch";
import { formatAlgiersDate, formatAlgiersTime } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { TeamReliabilityBadge } from "@/components/teams/TeamReliabilityBadge";
import { BookingOutcomeSection } from "./BookingOutcomeSection";
import { BookingStatusBanners } from "./BookingStatusBanners";
import { PaymentStatusBadge } from "./PaymentStatusBadge";
import { useBookingCommands } from "./useBookingCommands";

const REASON_MAX = 280;
const DETAILS_REFRESHED = "This booking request has expired or was cancelled meanwhile. Details have been refreshed.";

interface BookingDetailModalProps {
  bookingId: string;
  /** Shown until the full detail arrives. */
  initialBooking?: BookingDto | BookingDetailDto;
  open: boolean;
  onClose: () => void;
  /** Open on the decline panel (the Requests "Decline" button). */
  initialDeclineOpen?: boolean;
}

/** One Booking with every command the Pitch Owner can send on it. Closing is blocked while a command runs. */
export function BookingDetailModal({ bookingId, initialBooking, open, onClose, initialDeclineOpen = false }: BookingDetailModalProps) {
  const commands = useBookingCommands();
  const [panel, setPanel] = useState<"decline" | "cancel" | null>(initialDeclineOpen ? "decline" : null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [showScoreForm, setShowScoreForm] = useState(false);
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);

  const { data: detail } = useQuery<BookingDetailDto>({
    queryKey: queryKeys.bookingDetail(bookingId),
    queryFn: () => api.getBooking(bookingId),
    enabled: open && !!bookingId,
  });
  const booking = detail ?? (initialBooking as BookingDetailDto | undefined);

  const { data: matchState } = useQuery<MatchResultViewerState>({
    queryKey: queryKeys.matchResultStatus(booking?.matchId),
    queryFn: () => api.getMatchResultStatus(booking?.matchId as string),
    enabled: open && !!booking?.matchId,
  });

  if (!booking) return null;

  const { isProcessing } = commands;
  const permissions = booking.viewerPermissions;
  const isPending = booking.status === "PENDING_OWNER_CONFIRMATION";
  const isConfirmed = booking.status === "CONFIRMED";
  const isDeadlinePassed = new Date(booking.ownerResponseDeadline).getTime() <= Date.now();
  const canConfirm = Boolean(permissions?.canConfirm);
  const canDecline = Boolean(permissions?.canDecline);
  const canCancel = Boolean(isConfirmed && permissions?.canCancel);
  const canMarkPayment = Boolean(isConfirmed && permissions?.canMarkPayment);
  const canReportOutcome = Boolean(permissions?.canReportOutcome);
  // The Booking flag says the game ended; the match state says whether a score is still owed.
  const canSubmitScore = Boolean(
    permissions?.canSubmitScore && matchState?.viewerRole === "PITCH_OWNER" && !matchState.hasViewerSubmitted && !matchState.result,
  );
  const comparison = booking.comparison ?? booking.acceptedConditions;

  function openPanel(next: "decline" | "cancel" | null) {
    setPanel(next);
    setReason("");
    setReasonError(null);
  }

  async function submitReason() {
    const trimmed = reason.trim();
    if (!trimmed) {
      setReasonError(
        panel === "decline" ? "Tell the Organizer why you are declining." : "A cancellation reason is required for pitch owner cancellations.",
      );
      return;
    }
    setReasonError(null);
    const ok =
      panel === "decline" ? await commands.decline(booking!.id, trimmed, DETAILS_REFRESHED) : await commands.cancel(booking!.id, trimmed);
    if (ok) openPanel(null);
  }

  async function onSubmitScore(e: FormEvent) {
    e.preventDefault();
    if (!booking?.matchId) return;
    if (await commands.submitScore(booking, homeScore, awayScore)) setShowScoreForm(false);
  }

  const payment = (status: OfflinePaymentStatus, label: string, variant: "outline" | "ghost") =>
    booking.paymentStatus !== status && (
      <Button type="button" size="sm" variant={variant} disabled={isProcessing} onClick={() => void commands.updatePayment(booking.id, status)}>
        {label}
      </Button>
    );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !isProcessing) onClose();
      }}
      disablePointerDismissal={isProcessing}
    >
      <DialogContent showCloseButton={false} className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogHeader className="border-b border-border p-6">
          <div className="flex items-center gap-2">
            <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Booking Details & Actions</span>
            <span className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] text-muted-foreground">Africa/Algiers</span>
          </div>
          <DialogTitle className="font-heading text-2xl font-bold">{booking.pitch?.name ?? "Pitch Booking"}</DialogTitle>
          <DialogDescription className="sr-only">Booking details and the actions available to you.</DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {commands.error && (
            <div role="alert" className="space-y-1 rounded-xl border border-destructive/40 bg-destructive/15 p-3.5 text-xs text-destructive">
              <span className="block font-bold">Action Notice</span>
              <p>{commands.error}</p>
            </div>
          )}
          {commands.success && (
            <div role="status" className="rounded-xl border border-success/40 bg-success/15 p-3.5 text-xs font-medium text-success">
              {commands.success}
            </div>
          )}

          <div
            className={`flex items-center justify-between rounded-xl border p-4 ${
              isConfirmed
                ? "border-success/30 bg-success/10 text-success"
                : isPending
                  ? "border-primary/30 bg-primary/10 text-primary"
                  : booking.status === "EXPIRED"
                    ? "border-destructive/30 bg-destructive/10 text-destructive"
                    : "border-border bg-muted text-muted-foreground"
            }`}
          >
            <div>
              <span className="block font-mono text-xs font-semibold tracking-wider uppercase">STATUS: [{booking.status.replace(/_/g, " ")}]</span>
              <span className="mt-0.5 block font-heading text-lg font-bold">{booking.status.replace(/_/g, " ")}</span>
            </div>
            {isPending && (
              <div className="text-right">
                <span className="block font-mono text-xs text-muted-foreground">Response Due</span>
                <span className={`block font-mono text-xs font-bold ${isDeadlinePassed ? "text-destructive" : "text-primary"}`}>
                  {isDeadlinePassed ? "[EXPIRED] Passed" : formatAlgiersTime(booking.ownerResponseDeadline)}
                </span>
              </div>
            )}
          </div>

          <BookingStatusBanners booking={booking} />

          <section className="space-y-4 rounded-xl border border-border bg-card p-4" aria-label="Pitch, price and payment">
            <div className="flex items-center justify-between border-b border-border pb-2">
              <span className="font-mono text-xs tracking-wider text-muted-foreground uppercase">Pitch, Price & Payment</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-muted-foreground uppercase">Payment:</span>
                <PaymentStatusBadge status={booking.paymentStatus} />
              </div>
            </div>
            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <Fact label="Pitch" value={booking.pitch?.name ?? "Pitch"} note={booking.pitch?.surface ? `Surface: ${getSurfaceLabel(booking.pitch.surface)}` : undefined} />
              <Fact label="Total Price" value={formatDzd(booking.priceAmountMinor)} note="Pay at Venue (Offline)" emphasis />
              <Fact
                label="Date & Time"
                value={formatAlgiersDate(booking.startAt)}
                note={`${formatAlgiersTime(booking.startAt)} – ${formatAlgiersTime(booking.endAt)}`}
              />
              <Fact label="Game Option" value={gameOptionLabel(booking.format, booking.durationMinutes)} />
            </dl>

            {canMarkPayment && (
              <div className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background p-3 sm:flex-row sm:items-center">
                <div>
                  <span className="block font-mono text-xs font-bold text-foreground">Record Offline Payment</span>
                  <span className="block text-[11px] text-muted-foreground">Settled at venue. Never affects team reliability or match results.</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {payment("PAID_AT_VENUE", "Mark Paid at Venue", "outline")}
                  {payment("WAIVED", "Mark Waived", "outline")}
                  {payment("UNPAID", "Undo to Unpaid", "ghost")}
                </div>
              </div>
            )}
          </section>

          <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-label="Competing Teams and reliability">
            <span className="block font-mono text-xs tracking-wider text-muted-foreground uppercase">Competing Teams & Reliability</span>
            <TeamRow role="Challenger (Organizer)" name={booking.challengerTeam?.name ?? "Challenger Team"} teamId={booking.challengerTeamId} />
            <TeamRow role="Challenged Opponent" name={booking.opponentTeam?.name ?? "Opponent Team"} teamId={booking.opponentTeamId} />
          </section>

          {comparison && (
            <section className="space-y-2 rounded-xl border border-border bg-card p-4" aria-label="Challenge Compatibility Check">
              <span className="block font-mono text-xs tracking-wider text-muted-foreground uppercase">Challenge Compatibility Check</span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <Check label="Format" ok={comparison.formatMatches} yes="Matches" no="Mismatch" />
                <Check label="Time Window" ok={comparison.withinWindow} yes="In Window" no="Out of Window" />
                <Check label="Radius" ok={comparison.withinRadius} yes="Within Area" no="Too Far" />
              </div>
            </section>
          )}

          {canSubmitScore && (
            <section className="space-y-3 rounded-xl border border-primary/30 bg-card p-4" aria-label="Match result submission">
              <div className="flex items-center justify-between">
                <div>
                  <span className="block font-mono text-xs tracking-wider text-primary uppercase">Match Result Submission</span>
                  <h3 className="font-heading text-sm font-bold text-foreground">Submit Independent Pitch Owner Score</h3>
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => setShowScoreForm((v) => !v)}>
                  {showScoreForm ? "Hide Form" : "Enter Score"}
                </Button>
              </div>
              {showScoreForm && (
                <form onSubmit={(e) => void onSubmitScore(e)} className="space-y-3 border-t border-border pt-2">
                  <div className="grid grid-cols-2 gap-3">
                    <ScoreInput id="home-score-input" label={`${booking.challengerTeam?.name ?? "Home Team"} Score`} value={homeScore} onChange={setHomeScore} />
                    <ScoreInput id="away-score-input" label={`${booking.opponentTeam?.name ?? "Away Team"} Score`} value={awayScore} onChange={setAwayScore} />
                  </div>
                  <div className="flex justify-end">
                    <Button type="submit" disabled={isProcessing}>
                      {isProcessing ? "Submitting…" : "Submit Score"}
                    </Button>
                  </div>
                </form>
              )}
            </section>
          )}

          <BookingOutcomeSection
            key={booking.outcomeReport ? "reported" : "open"}
            booking={booking}
            canReportOutcome={canReportOutcome}
            isProcessing={isProcessing}
            onReport={(outcomes, notes) => void commands.reportOutcome(booking, outcomes, notes)}
          />

          {panel && (
            <section className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/10 p-4" aria-label={panel === "decline" ? "Decline Booking Request" : "Cancel Confirmed Booking"}>
              <span className="block font-heading text-sm font-bold text-foreground">
                {panel === "decline" ? "Decline Booking Request" : "Cancel Confirmed Booking (Pitch Owner)"}
              </span>
              {panel === "decline" ? (
                <p className="text-xs text-muted-foreground">
                  Are you sure you want to decline this request? The pitch slot will be returned to available inventory.
                </p>
              ) : (
                <div className="space-y-1 rounded-lg border border-success/30 bg-background p-3 text-xs">
                  <span className="block font-mono text-[11px] font-bold text-success uppercase">Reliability Protection: Excluded from Reliability</span>
                  <p className="text-[11px] text-muted-foreground">
                    Pitch Owner cancellation never penalises either team&apos;s reliability score or standing. Both teams remain in good standing.
                  </p>
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor="reason-input">
                  {panel === "decline" ? "Reason for declining (required, shared with the Organizer)" : "Reason for cancellation (required)"}
                </Label>
                {panel === "decline" ? (
                  <Input
                    id="reason-input"
                    value={reason}
                    maxLength={REASON_MAX}
                    placeholder="e.g. Pitch maintenance scheduled."
                    aria-invalid={Boolean(reasonError)}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setReasonError(null);
                    }}
                  />
                ) : (
                  <Textarea
                    id="reason-input"
                    rows={2}
                    value={reason}
                    maxLength={REASON_MAX}
                    placeholder="e.g. Pitch flooded due to heavy rain, emergency maintenance."
                    aria-invalid={Boolean(reasonError)}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setReasonError(null);
                    }}
                  />
                )}
                <span className="block text-right font-mono text-[10px] text-muted-foreground">
                  {reason.length}/{REASON_MAX}
                </span>
              </div>
              {reasonError && (
                <div role="alert" className="rounded bg-destructive/20 p-2.5 text-xs font-semibold text-destructive">
                  {reasonError}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" disabled={isProcessing} onClick={() => openPanel(null)}>
                  {panel === "decline" ? "Cancel" : "Keep Booking"}
                </Button>
                <Button type="button" variant="destructive" disabled={isProcessing} onClick={() => void submitReason()}>
                  {panel === "decline" ? (isProcessing ? "Declining…" : "Confirm Decline") : isProcessing ? "Cancelling…" : "Confirm Cancellation"}
                </Button>
              </div>
            </section>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 items-center justify-between rounded-none border-t border-border bg-card p-4 sm:flex-row">
          <Button type="button" variant="outline" disabled={isProcessing} onClick={onClose}>
            Close
          </Button>
          {isPending && panel !== "decline" && (
            <div className="flex items-center gap-2">
              {canDecline && (
                <Button type="button" variant="destructive" disabled={isProcessing} onClick={() => openPanel("decline")}>
                  Decline
                </Button>
              )}
              {canConfirm && (
                <Button type="button" disabled={isProcessing || isDeadlinePassed} onClick={() => void commands.confirm(booking.id, DETAILS_REFRESHED)}>
                  {isProcessing ? "Confirming…" : "Confirm Booking"}
                </Button>
              )}
            </div>
          )}
          {isConfirmed && panel !== "cancel" && canCancel && (
            <Button type="button" variant="destructive" disabled={isProcessing} onClick={() => openPanel("cancel")}>
              Cancel Booking
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Fact({ label, value, note, emphasis }: { label: string; value: string; note?: string; emphasis?: boolean }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="m-0">
        <span className={emphasis ? "block text-base font-bold text-primary" : "block font-semibold text-foreground"}>{value}</span>
        {note && <span className="block text-[11px] text-muted-foreground">{note}</span>}
      </dd>
    </div>
  );
}

function TeamRow({ role, name, teamId }: { role: string; name: string; teamId: string }) {
  return (
    <div className="flex items-center justify-between rounded-lg border border-border bg-background p-3">
      <div>
        <span className="block text-xs text-muted-foreground">{role}</span>
        <span className="font-heading text-sm font-bold text-foreground">{name}</span>
      </div>
      <TeamReliabilityBadge teamId={teamId} />
    </div>
  );
}

function Check({ label, ok, yes, no }: { label: string; ok: boolean; yes: string; no: string }) {
  return (
    <div className={`rounded border p-2 ${ok ? "border-success/30 bg-success/10 text-success" : "border-destructive/30 bg-destructive/10 text-destructive"}`}>
      <span className="block font-mono text-[10px]">{label}</span>
      <span className="font-bold">{ok ? yes : no}</span>
    </div>
  );
}

function ScoreInput({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (value: number) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="number"
        min={0}
        max={99}
        value={value}
        className="text-center font-mono text-lg font-bold"
        onChange={(e) => onChange(Math.min(99, Math.max(0, parseInt(e.target.value, 10) || 0)))}
      />
    </div>
  );
}
