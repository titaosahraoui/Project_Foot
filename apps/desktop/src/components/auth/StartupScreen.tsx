import { PlainScreen } from "@/components/layout/PlainScreen";
import { Button } from "@/components/ui/button";

/** Shown before the router while the stored session is restored, or when the API is unreachable. */
export function StartupScreen({ unreachable, onRetry }: { unreachable: boolean; onRetry: () => void }) {
  return (
    <PlainScreen className="items-center gap-4 text-center">
      <span className="font-heading text-2xl font-bold uppercase text-primary">FootConnect</span>
      {unreachable ? (
        <>
          <p className="max-w-sm text-sm text-muted-foreground">
            Can't reach FootConnect. Check this PC's internet connection, then try again. You are still
            signed in.
          </p>
          <Button onClick={onRetry}>Try again</Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Loading…</p>
      )}
    </PlainScreen>
  );
}
