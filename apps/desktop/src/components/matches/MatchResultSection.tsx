import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { MatchDetail, MatchResultSubmitterRole, MatchResultViewerState } from "@footconnect/shared";
import { ScoreStepper } from "@/components/matches/ScoreStepper";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, isStateConflict } from "@/lib/api";
import { useAuth } from "@/lib/auth/AuthContext";
import { invalidateOwnerBookingQueries } from "@/lib/bookingQueries";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { useCommandKeys } from "@/lib/idempotency";
import { matchResultPollInterval } from "@/lib/matchPresentation";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";

const DISPUTE_MAX = 500;

function Notice({ tone, children }: { tone: "error" | "success"; children: string }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn("rounded-xl border p-4 font-mono text-xs", tone === "error" ? "border-destructive/30 bg-destructive/15 text-destructive" : "border-success/30 bg-success/15 text-success")}
    >
      {children}
    </div>
  );
}

function ConsensusBadge({ state, windowOpen }: { state: MatchResultViewerState | undefined; windowOpen: boolean }) {
  const disputed = state?.status === "DISPUTED" || state?.dispute?.status === "OPEN";
  const label = disputed ? "DISPUTED" : windowOpen ? "MAJORITY_PENDING" : state?.result?.verificationMethod;
  if (!label) return null;
  const tone = disputed ? "border-destructive/40 bg-destructive/20 text-destructive" : windowOpen ? "border-warning/40 bg-warning/20 text-warning" : "border-success/40 bg-success/20 text-success";
  return <span className={cn("inline-flex items-center rounded-full border px-3 py-1 font-mono text-xs font-bold", tone)}>{label}</span>;
}

function resultWord(own: number, other: number) {
  return own > other ? "Win" : own < other ? "Loss" : "Draw";
}

/** The three-party result: submit a score, wait for consensus, dispute, and once verified the Elo change. */
export function MatchResultSection({ match }: { match: MatchDetail }) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { keyFor, settle } = useCommandKeys();

  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [isSubmittingScore, setIsSubmittingScore] = useState(false);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [scoreSuccess, setScoreSuccess] = useState<string | null>(null);

  const [disputeReason, setDisputeReason] = useState("");
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const [disputeSuccess, setDisputeSuccess] = useState<string | null>(null);

  const { data: resultStatus, isLoading } = useQuery<MatchResultViewerState>({
    queryKey: queryKeys.matchResultStatus(match.id),
    queryFn: () => api.getMatchResultStatus(match.id),
    refetchInterval: (query) => matchResultPollInterval(query.state.data),
  });

  const isVerified = resultStatus?.result != null || match.status === "VERIFIED";
  const homeHistory = useQuery({
    queryKey: queryKeys.teamRatingHistory(match.homeTeamId),
    queryFn: () => api.getTeamRatingHistory(match.homeTeamId, { page: 1, pageSize: 50 }),
    enabled: isVerified,
  });
  const awayHistory = useQuery({
    queryKey: queryKeys.teamRatingHistory(match.awayTeamId),
    queryFn: () => api.getTeamRatingHistory(match.awayTeamId, { page: 1, pageSize: 50 }),
    enabled: isVerified,
  });
  const homeRating = homeHistory.data?.items?.find((h) => h.matchId === match.id);
  const awayRating = awayHistory.data?.items?.find((h) => h.matchId === match.id);

  const viewerRole: MatchResultSubmitterRole | null =
    resultStatus?.viewerRole ??
    (user?.id === match.homeCaptainId ? "HOME_CAPTAIN" : user?.id === match.awayCaptainId ? "AWAY_CAPTAIN" : user?.id === match.pitchOwnerId ? "PITCH_OWNER" : null);
  const canSubmit = viewerRole !== null && resultStatus !== undefined && !resultStatus.hasViewerSubmitted && match.status !== "CANCELLED";

  const isConsensusClosed = resultStatus?.result != null || resultStatus?.status === "VERIFIED" || resultStatus?.status === "DISPUTED";
  const isMajorityWindowOpen = resultStatus?.consensusWindow?.status === "OPEN" && !resultStatus.result;
  const isDissentingViewer = !!resultStatus?.consensusWindow && viewerRole === resultStatus.consensusWindow.dissentingRole;
  const isDisputed = resultStatus?.status === "DISPUTED" || resultStatus?.dispute?.status === "OPEN";

  const roleName = (role: MatchResultSubmitterRole) =>
    role === "HOME_CAPTAIN" ? `${match.homeTeam.name} Captain` : role === "AWAY_CAPTAIN" ? `${match.awayTeam.name} Captain` : `Pitch Owner (${match.pitch.name})`;

  async function refresh() {
    await Promise.all([
      invalidateOwnerBookingQueries(queryClient, { matchId: match.id }),
      queryClient.invalidateQueries({ queryKey: queryKeys.match(match.id) }),
    ]);
  }

  async function onSubmitScore(e: FormEvent) {
    e.preventDefault();
    setIsSubmittingScore(true);
    setScoreError(null);
    setScoreSuccess(null);
    const command = `score:${match.id}`;
    try {
      await api.submitMatchResult(match.id, { homeScore, awayScore }, keyFor(command));
      settle(command);
      setScoreSuccess("Match score submitted successfully!");
      await refresh();
    } catch (err: unknown) {
      if (isStateConflict(err)) {
        settle(command);
        setScoreError("This match changed in the meantime. Details have been refreshed.");
        await refresh();
      } else {
        // Scores and the key stay, so a retry replays the same command.
        setScoreError(err instanceof Error ? err.message : "Failed to submit match score. You may retry safely.");
      }
    } finally {
      setIsSubmittingScore(false);
    }
  }

  async function onDispute(e: FormEvent) {
    e.preventDefault();
    const reason = disputeReason.trim();
    if (!reason) {
      setDisputeError("A dispute reason is required (1 to 500 characters).");
      return;
    }
    setIsSubmittingDispute(true);
    setDisputeError(null);
    setDisputeSuccess(null);
    try {
      await api.disputeMatchResult(match.id, { reason });
      setDisputeSuccess("Dispute lodged successfully. Fixture escalated to Admin Review.");
      setDisputeReason("");
      await refresh();
    } catch (err: unknown) {
      setDisputeError(err instanceof Error ? err.message : "Failed to lodge dispute. Please verify input.");
    } finally {
      setIsSubmittingDispute(false);
    }
  }

  const ratingCard = (name: string, side: string, rating: typeof homeRating, own: number, other: number) =>
    rating && (
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between">
          <span className="truncate text-xs font-bold text-primary uppercase">{name}</span>
          <span className="font-mono text-[11px] text-muted-foreground">{side}</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-base font-bold">
          <span>{rating.ratingBefore}</span>
          <span className="text-muted-foreground">→</span>
          <span className={rating.ratingChange > 0 ? "text-success" : rating.ratingChange < 0 ? "text-destructive" : "text-warning"}>
            {rating.ratingChange > 0 ? `+${rating.ratingChange}` : rating.ratingChange}
          </span>
          <span className="text-muted-foreground">→</span>
          <span>{rating.ratingAfter}</span>
        </div>
        <div className="font-mono text-[11px] text-muted-foreground">
          Result: {resultWord(own, other)} · Expected: {Number(rating.expectedScore).toFixed(2)}
        </div>
      </div>
    );

  return (
    <section className="space-y-6 rounded-2xl border border-border-strong bg-card p-6 md:p-8" aria-label="Match result">
      <div className="flex flex-col items-start justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div>
          <span className="font-mono text-xs font-bold tracking-wider text-primary uppercase">Three-Party Result Consensus</span>
          <h2 className="text-xl font-bold tracking-wide">MATCH RESULT & SCORE VERIFICATION</h2>
        </div>
        <ConsensusBadge state={resultStatus} windowOpen={isMajorityWindowOpen} />
      </div>

      {isLoading && <div className="py-8 text-center font-mono text-sm text-muted-foreground">Synchronizing score submissions & consensus state…</div>}

      {!isLoading && canSubmit && (
        <div className="space-y-6">
          <div className="space-y-1 rounded-xl border border-border bg-background p-4">
            <h3 className="text-base font-bold">SUBMIT OFFICIAL MATCH SCORE</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              As the <strong className="text-primary">{viewerRole ? roleName(viewerRole) : "authorized participant"}</strong>, enter the final match score below.
              Scores from other parties remain hidden until you submit your score.
            </p>
            <div className="pt-1 font-mono text-xs text-muted-foreground">
              Submissions recorded: <strong>{resultStatus?.submittedRoleCount ?? 0} / 3</strong> parties
            </div>
          </div>
          {scoreError && <Notice tone="error">{scoreError}</Notice>}
          {scoreSuccess && <Notice tone="success">{scoreSuccess}</Notice>}
          <form onSubmit={(e) => void onSubmitScore(e)} className="space-y-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <ScoreStepper teamName={match.homeTeam.name} side="HOME" value={homeScore} disabled={isSubmittingScore} onChange={setHomeScore} />
              <ScoreStepper teamName={match.awayTeam.name} side="AWAY" value={awayScore} disabled={isSubmittingScore} onChange={setAwayScore} />
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="lg" disabled={isSubmittingScore}>
                {isSubmittingScore ? "SUBMITTING SCORE…" : "CONFIRM & SUBMIT SCORE"}
              </Button>
            </div>
          </form>
        </div>
      )}

      {!isLoading && resultStatus?.hasViewerSubmitted && !isConsensusClosed && (
        <div className="space-y-3 rounded-xl border border-success/30 bg-background p-6">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-bold tracking-wider text-success uppercase">✓ Your submitted score</span>
            <span className="font-mono text-xs text-muted-foreground">Role: {viewerRole ? roleName(viewerRole) : "You"}</span>
          </div>
          <div className="flex items-center justify-center gap-6 py-2">
            <span className="text-lg font-bold">{match.homeTeam.name}</span>
            <span className="rounded-xl border border-border bg-card px-4 py-1 text-4xl font-black text-primary">
              {resultStatus.mySubmission?.homeScore} - {resultStatus.mySubmission?.awayScore}
            </span>
            <span className="text-lg font-bold">{match.awayTeam.name}</span>
          </div>
          <p className="border-t border-border pt-2 text-center font-mono text-xs text-muted-foreground">
            Other scores remain hidden to ensure unprompted consensus. Submissions: <strong>{resultStatus.submittedRoleCount} / 3</strong> completed.
          </p>
        </div>
      )}

      {!isLoading && isMajorityWindowOpen && resultStatus?.consensusWindow && (
        <div className="space-y-4 rounded-xl border border-warning/30 bg-warning/10 p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-sm font-bold text-warning uppercase">Majority score proposed (24-hour consensus window)</span>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Two parties agree on the final score. If no dispute is lodged before the window closes, the proposed score verifies automatically.
              </p>
            </div>
            <div className="text-right font-mono text-xs">
              <span className="block text-muted-foreground">CLOSES AT</span>
              <span className="font-bold">{formatAlgiersDateTime(resultStatus.consensusWindow.closesAt)}</span>
            </div>
          </div>
          <div className="flex items-center justify-center gap-6 py-2">
            <span className="font-bold">{match.homeTeam.name}</span>
            <span className="rounded-lg border border-warning/30 bg-background px-4 py-1 text-3xl font-black text-warning">
              {resultStatus.consensusWindow.proposedHomeScore} - {resultStatus.consensusWindow.proposedAwayScore}
            </span>
            <span className="font-bold">{match.awayTeam.name}</span>
          </div>
          {isDissentingViewer && (
            <div className="space-y-3 border-t border-warning/20 pt-4">
              <div className="text-xs font-bold text-destructive">YOU ARE DESIGNATED AS THE DISSENTING ROLE. DISPUTE THIS PROPOSED SCORE:</div>
              {disputeError && <Notice tone="error">{disputeError}</Notice>}
              {disputeSuccess && <Notice tone="success">{disputeSuccess}</Notice>}
              <form onSubmit={(e) => void onDispute(e)} className="space-y-3">
                <Textarea
                  rows={3}
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  placeholder="Explain why the proposed score is incorrect (1 to 500 characters)…"
                  disabled={isSubmittingDispute}
                  maxLength={DISPUTE_MAX}
                  aria-label="Dispute reason"
                />
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {disputeReason.length} / {DISPUTE_MAX} characters
                  </span>
                  <Button type="submit" variant="destructive" disabled={isSubmittingDispute || !disputeReason.trim()}>
                    {isSubmittingDispute ? "Lodging Dispute…" : "Dispute Proposed Result"}
                  </Button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {!isLoading && isDisputed && !resultStatus?.result && (
        <div className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/10 p-6">
          <span className="text-sm font-bold text-destructive uppercase">Disputed match result — escalated to the Admin queue</span>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Consensus could not be reached or a dispute was registered by the dissenting participant. An Admin will review the submissions and decide the verified score.
          </p>
          {resultStatus?.dispute?.reason && (
            <div className="rounded-lg border border-destructive/20 bg-background p-3 font-mono text-xs text-destructive">
              <strong className="mb-0.5 block text-foreground">Dispute Reason:</strong>&quot;{resultStatus.dispute.reason}&quot;
            </div>
          )}
        </div>
      )}

      {!isLoading && resultStatus?.result && (
        <div className="space-y-6">
          <div className="space-y-2 rounded-xl border border-success/30 bg-background p-6 text-center">
            <span className="font-mono text-xs font-bold tracking-wider text-success uppercase">Official verified result ({resultStatus.result.verificationMethod})</span>
            <div className="flex items-center justify-center gap-6 py-2">
              <span className="text-2xl font-bold">{match.homeTeam.name}</span>
              <span className="rounded-2xl border border-success/40 bg-card px-6 py-2 text-5xl font-black text-success">
                {resultStatus.result.homeScore} - {resultStatus.result.awayScore}
              </span>
              <span className="text-2xl font-bold">{match.awayTeam.name}</span>
            </div>
            <p className="font-mono text-xs text-muted-foreground">Verified on {formatAlgiersDateTime(resultStatus.result.verifiedAt)}</p>
          </div>

          <div className="space-y-4 rounded-xl border border-border bg-background p-6">
            <h3 className="border-b border-border pb-3 text-sm font-bold tracking-wider uppercase">Rating movement & Elo updates (read-only)</h3>
            {homeHistory.isLoading || awayHistory.isLoading ? (
              <div className="py-4 text-center font-mono text-xs text-muted-foreground">Synchronizing team rating history…</div>
            ) : homeRating && awayRating ? (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {ratingCard(match.homeTeam.name, "Home Team", homeRating, resultStatus.result.homeScore, resultStatus.result.awayScore)}
                {ratingCard(match.awayTeam.name, "Away Team", awayRating, resultStatus.result.awayScore, resultStatus.result.homeScore)}
              </div>
            ) : (
              <div className="py-2 text-center font-mono text-xs text-muted-foreground">Rating calculation recorded atomically upon verification.</div>
            )}
          </div>

          {resultStatus.allSubmissions && resultStatus.allSubmissions.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">Three-Party Submission Records</h3>
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {resultStatus.allSubmissions.map((sub) => (
                  <li key={sub.id} className="space-y-1 rounded-xl border border-border bg-card p-4">
                    <div className="truncate text-xs font-bold text-primary">{roleName(sub.role)}</div>
                    <div className="text-xl font-bold">
                      {sub.homeScore} - {sub.awayScore}
                    </div>
                    <div className="font-mono text-[10px] text-muted-foreground">{formatAlgiersDateTime(sub.submittedAt)}</div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
