import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DisputeQueueNotice } from "./useDisputeQueue";

export interface DisputeListState {
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  errorFallbackMessage: string;
  onRetry: () => void;
  isEmpty: boolean;
  loadingFallback: ReactNode;
  emptyFallback: ReactNode;
}

interface DisputeSplitLayoutProps {
  notice: DisputeQueueNotice;
  listHeader: ReactNode;
  listState: DisputeListState;
  listContent: ReactNode;
  detailContent: ReactNode;
  emptyDetailMessage: string;
  emptyDetailDashed?: boolean;
  splitClassName?: string;
}

/** Shared queue notice + 5/7 split layout (list state handling on the left, detail on the right). */
export function DisputeSplitLayout({
  notice,
  listHeader,
  listState,
  listContent,
  detailContent,
  emptyDetailMessage,
  emptyDetailDashed = false,
  splitClassName,
}: DisputeSplitLayoutProps) {
  return (
    <>
      {notice &&
        (notice.kind === "error" ? (
          <Alert variant="destructive" className="border-destructive/40 bg-destructive/10">
            <AlertDescription className="font-mono text-xs">{notice.message}</AlertDescription>
          </Alert>
        ) : (
          <div
            role="status"
            className="rounded-xl border border-success/40 bg-success/10 p-3.5 font-mono text-xs text-success"
          >
            ✓ {notice.message}
          </div>
        ))}

      <div className={cn("grid grid-cols-1 gap-6 lg:grid-cols-12", splitClassName)}>
        <div className="space-y-3 lg:col-span-5">
          {listHeader}
          {listState.isLoading ? (
            listState.loadingFallback
          ) : listState.isError ? (
            <Alert variant="destructive" className="border-destructive/40 bg-destructive/10">
              <AlertDescription className="space-y-3">
                <p>
                  {listState.error instanceof Error
                    ? listState.error.message
                    : listState.errorFallbackMessage}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={listState.onRetry}>
                  Retry
                </Button>
              </AlertDescription>
            </Alert>
          ) : listState.isEmpty ? (
            listState.emptyFallback
          ) : (
            listContent
          )}
        </div>

        <div className="lg:col-span-7">
          {detailContent ?? (
            <div
              className={cn(
                "rounded-2xl border bg-card p-12 text-center font-mono text-xs text-muted-foreground",
                emptyDetailDashed ? "border-dashed border-border" : "border-border",
              )}
            >
              {emptyDetailMessage}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
