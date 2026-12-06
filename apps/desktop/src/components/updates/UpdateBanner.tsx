import { useSyncExternalStore } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { appUpdates } from "@/lib/appUpdates";

/** Offers the update found at launch. Never blocks the page underneath. */
export function UpdateBanner() {
  const state = useSyncExternalStore(appUpdates.subscribe, appUpdates.getSnapshot);
  if (state.status === "idle") return null;

  const installing = state.status === "installing";
  return (
    <Alert variant={state.status === "failed" ? "destructive" : "default"} className="rounded-none border-x-0 border-t-0">
      <AlertTitle>Version {state.version} is ready</AlertTitle>
      <AlertDescription>
        {state.status === "failed"
          ? state.message
          : installing
            ? "Installing. The app restarts by itself."
            : "Restart to update. You can keep working until then."}
      </AlertDescription>
      <AlertAction className="flex gap-2">
        <Button size="sm" disabled={installing} onClick={() => void appUpdates.install()}>
          {installing ? "Installing…" : state.status === "failed" ? "Try again" : "Restart to update"}
        </Button>
        {!installing && (
          <Button size="sm" variant="ghost" onClick={appUpdates.dismiss}>
            Later
          </Button>
        )}
      </AlertAction>
    </Alert>
  );
}
