import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AdminBookingOutcomeDispute,
  BookingTeamOutcomeType,
  TeamReliabilitySummary,
} from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  ADMIN_OUTCOME_OPTIONS,
  getResolvedOutcomeLabel,
  parseBookingDisputeResolution,
} from "@/lib/adminDisputes";
import { invalidateAdminBookingDisputes } from "@/lib/adminQueries";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { DisputeReasonField } from "./DisputeReasonField";
import { DisputeStatusBadge } from "./DisputeStatusBadge";
import { useDisputeResolution } from "./useDisputeResolution";

const SELECT_CLASS =
  "min-h-11 w-full rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

interface BookingOutcomeDisputeDetailProps {
  dispute: AdminBookingOutcomeDispute;
  onResolved: (message: string) => void;
  onConflict: (message: string) => void;
  onFormInteraction: () => void;
}

/** Inspection and adjudication panel for one Booking outcome dispute. */
export function BookingOutcomeDisputeDetail({
  dispute,
  onResolved,
  onConflict,
  onFormInteraction,
}: BookingOutcomeDisputeDetailProps) {
  const queryClient = useQueryClient();
  const [selectedOutcome, setSelectedOutcome] = useState<BookingTeamOutcomeType>("COMPLETED");
  const [resolutionReason, setResolutionReason] = useState("");

  const affectedTeamId = dispute.teamOutcome?.teamId;
  const { data: teamReliability, isLoading: reliabilityLoading } = useQuery<TeamReliabilitySummary>({
    queryKey: queryKeys.adminTeamReliability(affectedTeamId),
    queryFn: () => api.getTeamReliability(affectedTeamId!),
    enabled: !!affectedTeamId,
  });

  const resolution = useDisputeResolution({
    parse: parseBookingDisputeResolution,
    mutate: (input) => api.resolveAdminBookingOutcomeDispute(dispute.id, input),
    invalidate: () => invalidateAdminBookingDisputes(queryClient, affectedTeamId),
    successMessage: (input) => `Dispute resolved as ${input.outcome} successfully!`,
    fallbackError: "Failed to resolve dispute. Please verify input.",
    onSuccessReset: () => setResolutionReason(""),
    onResolved,
    onConflict,
    onFormInteraction,
  });

  const report = dispute.teamOutcome?.report;
  const reliabilityLabel = teamReliability?.label ?? "NEW";
  const reliabilityTone =
    reliabilityLabel === "RELIABLE"
      ? "border-success/30 bg-success/10 text-success"
      : reliabilityLabel === "AT_RISK"
        ? "border-destructive/30 bg-destructive/10 text-destructive"
        : "border-primary/30 bg-primary/10 text-primary";

  const statCells = [
    { label: "COMPLETED", value: teamReliability?.completed ?? 0, tone: "text-foreground" },
    { label: "LATE CANCEL", value: teamReliability?.lateCancellations ?? 0, tone: "text-warning" },
    { label: "NO SHOW", value: teamReliability?.noShows ?? 0, tone: "text-destructive" },
    { label: "RESOLVED", value: teamReliability?.resolvedCount ?? 0, tone: "text-foreground" },
    { label: "QPTS", value: teamReliability?.earnedQuarterPoints ?? 0, tone: "text-primary" },
  ];

  return (
    <div className="space-y-6 rounded-2xl border border-border bg-card p-6">
      <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
        <div>
          <span className="mb-0.5 block font-mono text-xs text-muted-foreground uppercase">
            Case Inspection
          </span>
          <h2 className="font-heading text-2xl font-bold text-foreground">
            {dispute.teamOutcome?.team.name ?? "Team"} Adjudication
          </h2>
        </div>
        <DisputeStatusBadge
          status={dispute.status}
          prefix="STATUS: "
          className="px-2.5 py-1 text-xs"
        />
      </div>

      <section className="space-y-2 rounded-xl border border-border bg-background p-4">
        <div className="flex items-center justify-between gap-2 border-b border-border pb-1.5 text-xs">
          <span className="font-mono font-bold text-primary uppercase">1. ORIGINAL OWNER REPORT</span>
          <span className="font-mono text-muted-foreground">
            Reported: {report?.reportedAt ? formatAlgiersDateTime(report.reportedAt) : "—"}
          </span>
        </div>
        <div className="space-y-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Owner Reported Outcome:</span>
            <span className="font-mono font-bold text-foreground">
              {dispute.teamOutcome?.type ?? "—"}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Response Deadline:</span>
            <span className="font-mono text-muted-foreground">
              {dispute.teamOutcome?.responseDeadline
                ? formatAlgiersDateTime(dispute.teamOutcome.responseDeadline)
                : "—"}
            </span>
          </div>
          {report?.notes && (
            <div className="mt-1 rounded border border-border bg-card p-2">
              <span className="block font-mono text-[10px] text-muted-foreground">Owner Notes:</span>
              <p className="text-foreground italic">&quot;{report.notes}&quot;</p>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-2 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
        <div className="flex items-center justify-between gap-2 border-b border-destructive/20 pb-1.5 text-xs">
          <span className="font-mono font-bold text-destructive uppercase">
            2. CAPTAIN DISPUTE EVIDENCE
          </span>
          <span className="font-mono text-destructive">
            Submitted: {formatAlgiersDateTime(dispute.createdAt)}
          </span>
        </div>
        <div>
          <span className="block font-mono text-[10px] text-destructive uppercase">
            Captain Reason:
          </span>
          <p className="mt-1 rounded border border-destructive/20 bg-background p-2.5 text-xs leading-relaxed text-foreground">
            &quot;{dispute.reason}&quot;
          </p>
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-border bg-background p-4">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono font-bold text-muted-foreground uppercase">
            3. TEAM RELIABILITY STATS &amp; COUNTS
          </span>
          <span className={cn("rounded border px-2 py-0.5 font-mono text-xs font-bold", reliabilityTone)}>
            {reliabilityLoading
              ? "Loading…"
              : `${reliabilityLabel}${teamReliability?.percentage != null ? ` (${teamReliability.percentage}%)` : ""}`}
          </span>
        </div>

        <div className="grid grid-cols-5 gap-2 text-center font-mono text-xs">
          {statCells.map((cell) => (
            <div key={cell.label} className="rounded border border-border bg-card p-2">
              <span className="block text-[10px] text-muted-foreground">{cell.label}</span>
              <span className={cn("text-sm font-bold", cell.tone)}>{cell.value}</span>
            </div>
          ))}
        </div>
      </section>

      {dispute.status === "RESOLVED" ? (
        <section className="space-y-2 rounded-xl border border-success/30 bg-success/10 p-5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono font-bold text-success uppercase">ADJUDICATION RESOLVED</span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {dispute.resolvedAt ? formatAlgiersDateTime(dispute.resolvedAt) : ""}
            </span>
          </div>
          <p className="font-heading text-sm font-bold text-foreground">
            Outcome Decided: {getResolvedOutcomeLabel(dispute)}
          </p>
          {dispute.resolutionNotes && (
            <div className="rounded border border-border bg-background p-2.5 text-xs">
              <span className="block font-mono text-[10px] text-muted-foreground">
                Resolution Reason:
              </span>
              <p className="text-foreground italic">&quot;{dispute.resolutionNotes}&quot;</p>
            </div>
          )}
        </section>
      ) : (
        <form
          onSubmit={(event) =>
            resolution.submit(event, { outcome: selectedOutcome, reason: resolutionReason })
          }
          noValidate
          className="space-y-4 pt-2"
        >
          <div className="border-b border-border pb-2">
            <span className="block font-heading text-base font-bold text-foreground">
              Admin Resolution Decision
            </span>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Select final outcome and document factual justification. Recomputes team reliability
              atomically.
            </p>
          </div>

          {resolution.resolveError && (
            <Alert variant="destructive" className="border-destructive/40 bg-destructive/10">
              <AlertDescription>
                <span className="mb-0.5 block font-bold">Adjudication Error</span>
                {resolution.resolveError}
              </AlertDescription>
            </Alert>
          )}

          <div className="space-y-1.5">
            <Label
              htmlFor="booking-dispute-outcome"
              className="font-mono text-xs text-muted-foreground uppercase"
            >
              Final Adjudicated Outcome:
            </Label>
            <select
              id="booking-dispute-outcome"
              value={selectedOutcome}
              onChange={(e) => setSelectedOutcome(e.target.value as BookingTeamOutcomeType)}
              disabled={resolution.isPending}
              className={SELECT_CLASS}
            >
              {ADMIN_OUTCOME_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <DisputeReasonField
            id="booking-dispute-reason"
            label="Resolution Reason (1-500 characters, required):"
            placeholder="State clear rationale for outcome resolution, evidence reviewed, referee statements..."
            value={resolutionReason}
            onChange={setResolutionReason}
            disabled={resolution.isPending}
          />

          <div className="flex justify-end pt-2">
            <Button
              type="submit"
              size="lg"
              disabled={resolution.isPending}
              className="min-h-11 px-6 font-heading text-xs font-bold tracking-wider uppercase"
            >
              {resolution.isPending ? "Resolving…" : "Adjudicate & Finalize Outcome"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
