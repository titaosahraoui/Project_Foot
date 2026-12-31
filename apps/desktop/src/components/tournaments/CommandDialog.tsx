import type { ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { Tournament } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { refreshTournaments } from "@/lib/tournamentQueries";

interface CommandDialogProps {
  title: string;
  description?: ReactNode;
  /** What pressing the button changes, one line for each thing. */
  changes?: readonly (string | false)[];
  children?: ReactNode;
  submit: string;
  submitting: string;
  keep: string;
  isDestructive?: boolean;
  /** Null when what was typed can't be sent. Only called on submit. */
  prepare?: () => boolean;
  /** Resolves to the tournament when the API answers with it. */
  run: () => Promise<Tournament | void>;
  success: string;
  /** The id of what gets the focus once it has closed, because its button may be gone. */
  focusAfter?: string;
  onClose: () => void;
}

/** One command on a tournament or a proposal, with what it changes. It stays open until the API has answered. */
export function CommandDialog({
  title,
  description,
  changes = [],
  children,
  submit,
  submitting,
  keep,
  isDestructive,
  prepare,
  run,
  success,
  focusAfter = "tournament-summary",
  onClose,
}: CommandDialogProps) {
  const queryClient = useQueryClient();
  const command = useMutation({
    mutationFn: run,
    onSuccess: async (tournament) => {
      toast.success(success);
      onClose();
      await refreshTournaments(queryClient, tournament ?? undefined);
    },
  });
  const lines = changes.filter((line): line is string => Boolean(line));

  return (
    <Dialog open onOpenChange={(open) => !open && !command.isPending && onClose()}>
      <DialogContent finalFocus={() => document.getElementById(focusAfter)}>
        <DialogHeader>
          <DialogTitle className="font-sans">{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <form
          noValidate
          className="contents"
          onSubmit={(e) => {
            e.preventDefault();
            if (!command.isPending && (!prepare || prepare())) command.mutate();
          }}
        >
          {children}
          {lines.length > 0 && (
            <ul aria-label="What changes" className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground">
              {lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          {command.isError && (
            <Alert variant="destructive">
              <AlertDescription>{command.error.message || "This could not be saved. Try again."}</AlertDescription>
            </Alert>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" aria-disabled={command.isPending} onClick={() => !command.isPending && onClose()}>
              {keep}
            </Button>
            <Button type="submit" variant={isDestructive ? "destructive" : "default"} aria-disabled={command.isPending}>
              {command.isPending ? submitting : submit}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
