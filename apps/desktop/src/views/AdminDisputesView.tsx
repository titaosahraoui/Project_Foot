import { useQuery } from "@tanstack/react-query";
import type { AdminBookingOutcomeDispute } from "@footconnect/shared";
import { BookingOutcomeDisputeDetail } from "@/components/admin/disputes/BookingOutcomeDisputeDetail";
import { PageHeader } from "@/components/layout/PageHeader";
import { DisputeQueueHeader } from "@/components/admin/disputes/DisputeQueueHeader";
import { DisputeSplitLayout } from "@/components/admin/disputes/DisputeSplitLayout";
import { DisputeStatusBadge } from "@/components/admin/disputes/DisputeStatusBadge";
import { DisputeStatusFilter } from "@/components/admin/disputes/DisputeStatusFilter";
import { useDisputeQueue } from "@/components/admin/disputes/useDisputeQueue";
import { BOOKING_OUTCOME_LEGEND } from "@/lib/adminDisputes";
import { api } from "@/lib/api";
import { formatAlgiersDateTime } from "@/lib/formatTime";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";

const LEGEND_TONE = {
  success: { border: "border-success/20", title: "text-success" },
  warning: { border: "border-warning/20", title: "text-warning" },
  destructive: { border: "border-destructive/20", title: "text-destructive" },
  neutral: { border: "border-border-strong", title: "text-foreground" },
} as const;

/** Booking outcome disputes (F12): filter OPEN ONLY / ALL DISPUTES, inspect evidence & reliability, adjudicate. */
export function AdminDisputesView() {
  const queue = useDisputeQueue<AdminBookingOutcomeDispute>();

  const {
    data: disputes,
    isLoading,
    isError,
    error,
    isRefetching,
    refetch,
  } = useQuery<AdminBookingOutcomeDispute[]>({
    queryKey: queryKeys.adminDisputes(queue.statusFilter),
    queryFn: () => api.getAdminBookingOutcomeDisputes(queue.statusFilter),
  });

  const selectedDispute = queue.pickSelected(disputes);

  return (
    <>
      <PageHeader title="Booking outcome dispute queue" context="Objective outcome review & reliability adjudication panel" />
      <div className="mx-auto w-full max-w-7xl space-y-8 p-4 md:p-8">
      <DisputeQueueHeader
        activeTab="booking"
        aside={<DisputeStatusFilter value={queue.statusFilter} onChange={queue.selectFilter} />}
      />

      <section
        aria-label="Reliability adjudication legend"
        className="space-y-3 rounded-xl border border-border bg-card p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold tracking-wider text-primary uppercase">
            ⚖️ Adjudication Standard: Explicit Effect on Reliability
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            Recomputes affected team reliability projection atomically
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 font-mono text-xs md:grid-cols-4">
          {BOOKING_OUTCOME_LEGEND.map((item) => {
            const tone = LEGEND_TONE[item.tone];
            return (
              <div key={item.outcome} className={cn("rounded-lg border bg-background p-3", tone.border)}>
                <span className={cn("mb-1 block font-bold", tone.title)}>{item.title}</span>
                <span className="block text-muted-foreground">{item.effect}</span>
                <span className="text-[10px] text-muted-foreground">{item.detail}</span>
              </div>
            );
          })}
        </div>
      </section>

      <DisputeSplitLayout
        notice={queue.notice}
        listHeader={
          <div className="flex items-center justify-between pb-1">
            <span className="font-mono text-xs text-muted-foreground uppercase">
              Active Cases ({disputes?.length ?? 0})
            </span>
            {isRefetching && (
              <span aria-live="polite" className="font-mono text-[10px] text-primary">
                Updating…
              </span>
            )}
          </div>
        }
        listState={{
          isLoading,
          isError,
          error,
          errorFallbackMessage: "Could not load booking outcome disputes.",
          onRetry: () => void refetch(),
          isEmpty: !disputes || disputes.length === 0,
          loadingFallback: (
            <div className="rounded-xl border border-border bg-card p-8 text-center font-mono text-xs text-muted-foreground">
              Loading disputes…
            </div>
          ),
          emptyFallback: (
            <div className="space-y-2 rounded-xl border border-border bg-card p-8 text-center">
              <span className="text-2xl" aria-hidden="true">
                🎉
              </span>
              <p className="font-heading text-sm font-bold text-foreground">Dispute Queue Clear</p>
              <p className="font-mono text-xs text-muted-foreground">
                There are no {queue.statusFilter === "OPEN" ? "open " : ""}booking outcome disputes.
              </p>
            </div>
          ),
        }}
        listContent={
          <ul className="space-y-2" aria-label="Booking outcome disputes list">
            {disputes?.map((dispute) => {
              const isSelected = selectedDispute?.id === dispute.id;
              return (
                <li key={dispute.id}>
                  <button
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => queue.selectDispute(dispute.id)}
                    className={cn(
                      "w-full rounded-xl border p-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      isSelected
                        ? "border-primary bg-muted"
                        : "border-border bg-card hover:border-border-strong",
                    )}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Case #{dispute.id.slice(0, 8)}
                      </span>
                      <DisputeStatusBadge status={dispute.status} />
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-heading text-sm font-bold text-foreground">
                          {dispute.teamOutcome?.team.name ?? "Team Outcome"}
                        </span>
                        <span className="shrink-0 font-mono text-xs text-primary">
                          {dispute.teamOutcome?.type}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs text-muted-foreground italic">
                        &quot;{dispute.reason}&quot;
                      </p>
                      <span className="block pt-1 font-mono text-[10px] text-muted-foreground">
                        Disputed: {formatAlgiersDateTime(dispute.createdAt)}
                      </span>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        }
        detailContent={
          selectedDispute ? (
            <BookingOutcomeDisputeDetail
              key={selectedDispute.id}
              dispute={selectedDispute}
              onResolved={queue.notifySuccess}
              onConflict={queue.notifyConflict}
              onFormInteraction={queue.clearNotice}
            />
          ) : null
        }
        emptyDetailMessage="Select a dispute case from the left queue to review and adjudicate."
      />
      </div>
    </>
  );
}
