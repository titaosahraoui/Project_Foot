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
import { buttonTextVariants, buttonVariants } from "@/components/ui/button";
import { Text, TextClassContext } from "@/components/ui/text";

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
          <AlertDialogAction className={buttonVariants({ variant: "destructive", className: "h-auto min-h-11" })} onPress={onConfirm}>
            {/* The Action sets the default button's text class; the destructive one comes from the kit. */}
            <TextClassContext.Provider value={buttonTextVariants({ variant: "destructive" })}>
              <Text>{confirmLabel}</Text>
            </TextClassContext.Provider>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { ConfirmDialog };
