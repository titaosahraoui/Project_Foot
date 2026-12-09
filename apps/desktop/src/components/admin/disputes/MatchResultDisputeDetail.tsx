import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { AdminMatchResultDispute } from "@footconnect/shared";
import { ScoreStepper } from "@/components/matches/ScoreStepper";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  getMatchDisputeOpenerLabel,
  getMatchDisputePitch,
  getMatchSubmitterLabel,
  parseMatchDisputeResolution,
} from "@/lib/adminDisputes";
import { invalidateAdminMatchDisputes } from "@/lib/adminQueries";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { DisputeReasonField } from "./DisputeReasonField";
import { DisputeStatusBadge } from "./DisputeStatusBadge";
import { useDisputeResolution } from "./useDisputeResolution";

interface MatchResultDisputeDetailProps {
  dispute: AdminMatchResultDispute;
  onResolved: (message: string) => void;
  onConflict: (message: string) => void;
  onFormInteraction: () => void;
}

/** Inspection and adjudication panel for one disputed match result. */
export function MatchResultDisputeDetail({
  dispute,
  onResolved,
  onConflict,
  onFormInteraction,
}: MatchResultDisputeDetailProps) {
  const queryClient = useQueryClient();
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [resolutionReason, setResolutionReason] = useState("");

  const resolution = useDisputeResolution({
    parse: parseMatchDisputeResolution,
    mutate: (input) => api.resolveAdminMatchResultDispute(dispute.id, input),
    invalidate: () => invalidateAdminMatchDisputes(queryClient, dispute.matchId),
    successMessage: (input) =>
      `Dispute resolved with official score ${input.homeScore} - ${input.awayScore} (ADMIN_RESOLVED).`,
    fallbackError: "Failed to resolve match dispute. Please verify input.",
    onSuccessReset: () => setResolutionReason(""),
    onResolved,
    onConflict,
    onFormInteraction,
  });

  const homeName = dispute.match?.homeTeam.name ?? "Home Team";
  const awayName = dispute.match?.awayTeam.name ?? "Away Team";
  const pitch = getMatchDisputePitch(dispute);
  const submissions = dispute.match?.resultSubmissions ?? [];

  return (
    <div className="space-y-6">
      <section className="space-y-4 rounded-2xl border border-border bg-card p-6">
        <div className="flex flex-col justify-between gap-2 border-b border-border pb-4 sm:flex-row sm:items-center">
          <div>
            <span className="block font-mono text-xs tracking-wider text-primary uppercase">
              Dispute Ref #{dispute.id.slice(0, 8)}
            </span>
            <h3 className="mt-0.5 font-heading text-2xl font-black text-foreground">
              {homeName} vs {awayName}
            </h3>
          </div>
          <DisputeStatusBadge
            status={dispute.status}
            className="self-start rounded-full px-3 py-1 text-xs sm:self-auto"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 font-mono text-xs sm:grid-cols-3">
          <div className="rounded-lg border border-border bg-background p-3">
            <span className="mb-1 block text-muted-foreground">HOME TEAM</span>
            <strong className="block text-foreground">{homeName}</strong>
            <span className="text-[11px] text-muted-foreground">
              Cap: {dispute.match?.homeCaptain.displayName ?? "—"}
            </span>
          </div>

          <div className="rounded-lg border border-border bg-background p-3">
            <span className="mb-1 block text-muted-foreground">AWAY TEAM</span>
            <strong className="block text-foreground">{awayName}</strong>
            <span className="text-[11px] text-muted-foreground">
              Cap: {dispute.match?.awayCaptain.displayName ?? "—"}
            </span>
          </div>

          <div className="rounded-lg border border-border bg-background p-3">
            <span className="mb-1 block text-muted-foreground">PITCH</span>
            <strong className="block truncate text-foreground">{pitch.name}</strong>
            <span className="text-[11px] text-muted-foreground">
              Owner: {dispute.match?.pitchOwner.displayName ?? "—"}
            </span>
          </div>
        </div>

        <div className="space-y-2 pt-2">
          <span className="block font-mono text-xs font-bold tracking-wider text-primary uppercase">
            Recorded Score Submissions
          </span>
          {submissions.length > 0 ? (
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label="Recorded score submissions">
              {submissions.map((sub) => (
                <li key={sub.id} className="space-y-1 rounded-xl border border-border bg-background p-3">
                  <span className="block truncate font-heading text-xs font-bold text-muted-foreground">
                    {getMatchSubmitterLabel(sub.role, dispute.match)}
                  </span>
                  <div className="font-heading text-2xl font-black text-foreground">
                    {sub.homeScore} - {sub.awayScore}
                  </div>
                  <span className="block font-mono text-[10px] text-muted-foreground">
                    {formatAlgiersDateTime(sub.submittedAt)}
                  </span>
                  {dispute.status === "OPEN" && (
                    <button
                      type="button"
                      onClick={() => {
                        setHomeScore(sub.homeScore);
                        setAwayScore(sub.awayScore);
                      }}
                      className="mt-1 font-mono text-[11px] text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      Use This Score
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-lg border border-border bg-background p-3 font-mono text-xs text-muted-foreground">
              No submissions recorded prior to dispute.
            </div>
          )}
        </div>

        <div className="space-y-1 rounded-xl border border-destructive/30 bg-destructive/10 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
            <span className="font-bold text-destructive">
              ⚠️ Formal Dispute Lodged By: {getMatchDisputeOpenerLabel(dispute)}
            </span>
            <span className="text-muted-foreground">{formatAlgiersDateTime(dispute.createdAt)}</span>
          </div>
          <p className="font-mono text-xs leading-relaxed text-foreground">
            &quot;{dispute.reason}&quot;
          </p>
        </div>
      </section>

      {dispute.status === "RESOLVED" ? (
        <section className="space-y-3 rounded-2xl border border-success/30 bg-success/10 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xl text-success" aria-hidden="true">
                ✓
              </span>
              <span className="font-heading text-base font-bold text-success uppercase">
                DISPUTE OFFICIALLY RESOLVED (ADMIN_RESOLVED)
              </span>
            </div>
            <span className="font-mono text-xs text-muted-foreground">
              {dispute.resolvedAt ? formatAlgiersDateTime(dispute.resolvedAt) : ""}
            </span>
          </div>

          <div className="flex items-center justify-center gap-6 py-2">
            <span className="font-heading text-lg font-bold text-foreground">{homeName}</span>
            <span className="rounded-xl border border-success/40 bg-background px-6 py-1 font-heading text-4xl font-black text-success">
              {dispute.resolvedHomeScore} - {dispute.resolvedAwayScore}
            </span>
            <span className="font-heading text-lg font-bold text-foreground">{awayName}</span>
          </div>

          {dispute.resolutionNotes && (
            <div className="rounded-lg border border-border bg-background p-3 font-mono text-xs text-muted-foreground">
              <strong className="mb-0.5 block text-foreground">Admin Resolution Notes:</strong>
              &quot;{dispute.resolutionNotes}&quot;
            </div>
          )}
        </section>
      ) : (
        <section className="space-y-6 rounded-2xl border border-border bg-card p-6">
          <div className="border-b border-border pb-4">
            <span className="block font-mono text-xs font-bold tracking-wider text-primary uppercase">
              Admin Action Required
            </span>
            <h4 className="mt-0.5 font-heading text-xl font-bold text-foreground">
              RESOLVE MATCH RESULT &amp; VERIFY FIXTURE
            </h4>
            <p className="mt-1 font-mono text-xs text-muted-foreground">
              Determines the final official score, records MatchResult as ADMIN_RESOLVED, and
              verifies the match subject to booking outcome clearance.
            </p>
          </div>

          {resolution.resolveError && (
            <Alert variant="destructive" className="border-destructive/40 bg-destructive/10">
              <AlertDescription className="font-mono text-xs">
                ⚠️ {resolution.resolveError}
              </AlertDescription>
            </Alert>
          )}

          <form
            onSubmit={(event) =>
              resolution.submit(event, { homeScore, awayScore, reason: resolutionReason })
            }
            noValidate
            className="space-y-6"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ScoreStepper
                teamName={homeName}
                side="HOME"
                value={homeScore}
                disabled={resolution.isPending}
                onChange={setHomeScore}
              />
              <ScoreStepper
                teamName={awayName}
                side="AWAY"
                value={awayScore}
                disabled={resolution.isPending}
                onChange={setAwayScore}
              />
            </div>

            <DisputeReasonField
              id="match-dispute-reason"
              label="Resolution Rationale & Audit Reason (1 - 500 characters)*"
              labelClassName="font-heading tracking-wider text-foreground"
              placeholder="Document your review findings (e.g., verified with pitch security footage, both captains confirmed verbally, etc.)…"
              value={resolutionReason}
              onChange={setResolutionReason}
              disabled={resolution.isPending}
              showCounter
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="submit"
                size="lg"
                disabled={resolution.isPending}
                className="min-h-11 px-6 font-heading text-xs font-bold tracking-wider uppercase"
              >
                {resolution.isPending
                  ? "RESOLVING DISPUTE…"
                  : `RESOLVE AS ${homeScore} - ${awayScore} (ADMIN_RESOLVED)`}
              </Button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
