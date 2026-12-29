import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Text } from "@/components/ui/text";
import { useDialogOpen } from "../../lib/player-activity";

/**
 * Asks before a destructive command: Close window, Decline, Cancel. The confirm button is
 * destructive, never lime, so the screen keeps its one lime action.
 */
function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = "Keep it",
  onConfirm,
  portalHost,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  portalHost?: string;
}) {
  useDialogOpen(open, () => onOpenChange(false));
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent portalHost={portalHost}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="h-auto min-h-11">
            <Text>{cancelLabel}</Text>
          </AlertDialogCancel>
          {/* The Action's own classes are the default button's; these turn it destructive. */}
          <AlertDialogAction
            className="bg-destructive active:bg-destructive/90 dark:bg-destructive/60 h-auto min-h-11"
            onPress={onConfirm}
          >
            <Text className="text-foreground">{confirmLabel}</Text>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { ConfirmDialog };
