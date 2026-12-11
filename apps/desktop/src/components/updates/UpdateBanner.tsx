import { useSyncExternalStore } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { appUpdates } from "@/lib/appUpdates";
import { cn } from "@/lib/utils";

interface UpdateBannerProps {
  /**
   * `banner` runs across the top of the screens without a sidebar; `card` sits in the sidebar
   * footer and hides when the sidebar is collapsed to icons.
   */
  variant?: "banner" | "card";
}

/** Offers the update found at launch. Never blocks the page underneath. */
export function UpdateBanner({ variant = "banner" }: UpdateBannerProps) {
  const state = useSyncExternalStore(appUpdates.subscribe, appUpdates.getSnapshot);
  if (state.status === "idle") return null;

  const installing = state.status === "installing";
  const card = variant === "card";
  const buttons = (
    <>
      <Button size="sm" disabled={installing} onClick={() => void appUpdates.install()}>
        {installing ? "Installing…" : state.status === "failed" ? "Try again" : "Restart to update"}
      </Button>
      {!installing && (
        <Button size="sm" variant="ghost" onClick={appUpdates.dismiss}>
          Later
        </Button>
      )}
    </>
  );

  return (
    <Alert
      // The card remounts with each page's sidebar; a polite status is not re-announced as an alert.
      role={card && state.status !== "failed" ? "status" : "alert"}
      variant={state.status === "failed" ? "destructive" : "default"}
      className={cn(card ? "group-data-[collapsible=icon]:hidden" : "rounded-none border-x-0 border-t-0")}
    >
      <AlertTitle>Version {state.version} is ready</AlertTitle>
      <AlertDescription>
        {state.status === "failed"
          ? state.message
          : installing
            ? "Installing. The app restarts by itself."
            : "Restart to update. You can keep working until then."}
        {card && <div className="mt-2 flex flex-wrap gap-2">{buttons}</div>}
      </AlertDescription>
      {!card && <AlertAction className="flex gap-2">{buttons}</AlertAction>}
    </Alert>
  );
}
