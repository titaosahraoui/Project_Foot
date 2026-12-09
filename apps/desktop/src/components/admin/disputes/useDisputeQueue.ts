import { useState } from "react";
import { pickSelectedDispute, type DisputeStatusFilter } from "@/lib/adminDisputes";

export type DisputeQueueNotice = { kind: "success" | "error"; message: string } | null;

/** Shared queue state for Admin dispute screens: status filter, selected item, and top-level notices. */
export function useDisputeQueue<T extends { id: string }>() {
  const [statusFilter, setStatusFilter] = useState<DisputeStatusFilter>("OPEN");
  const [selectedDisputeId, setSelectedDisputeId] = useState<string | null>(null);
  const [notice, setNotice] = useState<DisputeQueueNotice>(null);

  return {
    statusFilter,
    pickSelected: (disputes: readonly T[] | undefined) =>
      pickSelectedDispute(disputes, selectedDisputeId),
    notice,
    selectFilter(next: DisputeStatusFilter) {
      setStatusFilter(next);
      setNotice(null);
    },
    selectDispute(id: string) {
      setSelectedDisputeId(id);
      setNotice(null);
    },
    clearNotice() {
      setNotice(null);
    },
    notifySuccess(message: string) {
      setNotice({ kind: "success", message });
    },
    notifyConflict(message: string) {
      setNotice({ kind: "error", message });
    },
  };
}
