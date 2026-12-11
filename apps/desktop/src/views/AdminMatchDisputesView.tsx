import { useQuery } from "@tanstack/react-query";
import type { AdminMatchResultDispute } from "@footconnect/shared";
import { PageHeader } from "@/components/layout/PageHeader";
import { DisputeQueueHeader } from "@/components/admin/disputes/DisputeQueueHeader";
import { DisputeSplitLayout } from "@/components/admin/disputes/DisputeSplitLayout";
import { DisputeStatusBadge } from "@/components/admin/disputes/DisputeStatusBadge";
import { DisputeStatusFilter } from "@/components/admin/disputes/DisputeStatusFilter";
import { MatchResultDisputeDetail } from "@/components/admin/disputes/MatchResultDisputeDetail";
import { useDisputeQueue } from "@/components/admin/disputes/useDisputeQueue";
import {
  countOpenDisputes,
  getMatchDisputeOpenerLabel,
  getMatchDisputePitch,
} from "@/lib/adminDisputes";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";

/** Match result disputes (F13): filter OPEN ONLY / ALL DISPUTES, compare 3-party submissions, verify score. */
export function AdminMatchDisputesView() {
  const queue = useDisputeQueue<AdminMatchResultDispute>();

  const {
    data: disputes,
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
  } = useQuery<AdminMatchResultDispute[]>({
    queryKey: queryKeys.adminMatchDisputes(queue.statusFilter),
    queryFn: () => api.getAdminMatchResultDisputes(queue.statusFilter),
  });

  const selectedDispute = queue.pickSelected(disputes);
  const pendingCount = countOpenDisputes(disputes);

  return (
    <>
      <PageHeader title="Match result dispute queue" context="Three-party score consensus adjudication & administrative resolution panel" />
      <div className="mx-auto w-full max-w-7xl space-y-8 p-4 md:p-8">
      <DisputeQueueHeader activeTab="match" />

      <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-xs text-muted-foreground uppercase">FILTER STATUS:</span>
          <DisputeStatusFilter
            value={queue.statusFilter}
            onChange={queue.selectFilter}
            className="bg-background"
          />
        </div>

        <div className="font-mono text-xs text-muted-foreground">
          {isRefetching && (
            <span aria-live="polite" className="mr-2 text-primary">
              ● Updating…
            </span>
          )}
          Total Fixtures in Queue:{" "}
          <strong className="text-foreground">{disputes?.length ?? 0}</strong>
        </div>
      </div>

      <DisputeSplitLayout
        notice={queue.notice}
        splitClassName="items-start lg:gap-8"
        listHeader={
          <h2 className="flex items-center justify-between font-heading text-lg font-bold text-foreground">
            <span>DISPUTED FIXTURES</span>
            <span className="font-mono text-xs text-muted-foreground">{pendingCount} Pending</span>
          </h2>
        }
        listState={{
          isLoading,
          isError,
          error,
          errorFallbackMessage: "Could not load match result disputes.",
          onRetry: () => void refetch(),
          isEmpty: !disputes || disputes.length === 0,
          loadingFallback: (
            <div className="rounded-xl border border-border bg-card p-8 text-center font-mono text-xs text-muted-foreground">
              <div
                className="mx-auto mb-2 size-6 animate-spin rounded-full border-2 border-primary border-t-transparent"
                aria-hidden="true"
              />
              Loading dispute records…
            </div>
          ),
          emptyFallback: (
            <div className="space-y-2 rounded-xl border border-dashed border-border bg-card p-8 text-center">
              <span className="text-3xl text-success" aria-hidden="true">
                ✓
              </span>
              <div className="font-heading text-base font-bold text-foreground">
                NO MATCH DISPUTES IN QUEUE
              </div>
              <p className="font-mono text-xs text-muted-foreground">
                All match score consensus branches are verified or resolved.
              </p>
            </div>
          ),
        }}
        listContent={
          <ul className="space-y-3" aria-label="Match result disputes list">
            {disputes?.map((dispute) => {
              const isSelected = dispute.id === selectedDispute?.id;
              const homeName = dispute.match?.homeTeam.name ?? "Home Team";
              const awayName = dispute.match?.awayTeam.name ?? "Away Team";
              const pitch = getMatchDisputePitch(dispute);

              return (
                <li key={dispute.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => queue.selectDispute(dispute.id)}
                    className={cn(
                      "w-full rounded-xl border p-5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected
                        ? "border-primary bg-muted"
                        : "border-border bg-card hover:border-border-strong",
                    )}
                  >
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <span className="truncate font-heading text-base font-bold text-foreground">
                        {homeName} vs {awayName}
                      </span>
                      <DisputeStatusBadge status={dispute.status} />
                    </div>

                    <div className="mb-3 space-y-1 font-mono text-xs text-muted-foreground">
                      <div>
                        🏟 {pitch.name} ({pitch.city})
                      </div>
                      <div>📅 {formatAlgiersDateTime(dispute.createdAt)}</div>
                      <div>
                        ⚖️ Disputed by:{" "}
                        <strong className="text-foreground">
                          {getMatchDisputeOpenerLabel(dispute)}
                        </strong>
                      </div>
                    </div>

                    <div className="truncate rounded-lg border border-border bg-background p-2.5 font-mono text-xs text-destructive">
                      &quot;{dispute.reason}&quot;
                    </div>

                    {dispute.status === "RESOLVED" &&
                      dispute.resolvedHomeScore != null &&
                      dispute.resolvedAwayScore != null && (
                        <div className="mt-2 text-right font-mono text-xs text-success">
                          Resolved: {dispute.resolvedHomeScore} - {dispute.resolvedAwayScore}{" "}
                          (ADMIN_RESOLVED)
                        </div>
                      )}
                  </button>
                </li>
              );
            })}
          </ul>
        }
        detailContent={
          selectedDispute ? (
            <MatchResultDisputeDetail
              key={selectedDispute.id}
              dispute={selectedDispute}
              onResolved={queue.notifySuccess}
              onConflict={queue.notifyConflict}
              onFormInteraction={queue.clearNotice}
            />
          ) : null
        }
        emptyDetailDashed
        emptyDetailMessage="Select a disputed fixture from the list to review submissions and adjudicate."
      />
      </div>
    </>
  );
}
