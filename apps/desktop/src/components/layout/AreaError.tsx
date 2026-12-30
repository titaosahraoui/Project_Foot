import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/** An area of a page that failed to load, with Retry (or Dismiss). The rest of the page stays. */
export function AreaError({ message, onAction, actionLabel = "Retry" }: { message: string; onAction: () => void; actionLabel?: string }) {
  return (
    <Alert variant="destructive">
      <AlertDescription>{message}</AlertDescription>
      <AlertAction>
        <Button type="button" size="sm" variant="outline" onClick={onAction}>
          {actionLabel}
        </Button>
      </AlertAction>
    </Alert>
  );
}
