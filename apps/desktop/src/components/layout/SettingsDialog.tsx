import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { autostart } from "@/lib/autostart";
import { readKeepRunning, writeKeepRunning } from "@/lib/keepRunning";

/** How the app behaves on this PC. Opened from the account menu, by Pitch Owners. */
export function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Settings</DialogTitle>
          <DialogDescription>For this PC. Changes are saved right away.</DialogDescription>
        </DialogHeader>
        <SettingsFields />
      </DialogContent>
    </Dialog>
  );
}

function SettingsFields() {
  const [keepRunning, setKeepRunning] = useState(() => readKeepRunning(window.localStorage));
  // Null until Windows has answered.
  const [startWithWindows, setStartWithWindows] = useState<boolean | null>(null);

  useEffect(() => {
    autostart.isEnabled().then(setStartWithWindows, () => toast.error("Windows' startup setting could not be read."));
  }, []);

  function changeKeepRunning(next: boolean) {
    writeKeepRunning(window.localStorage, next);
    setKeepRunning(next);
  }

  async function changeStartWithWindows(next: boolean) {
    setStartWithWindows(null);
    try {
      setStartWithWindows(await autostart.set(next));
    } catch {
      setStartWithWindows(!next);
      toast.error("Windows did not save this setting. Try again.");
    }
  }

  return (
    <FieldGroup className="gap-3">
      <Field orientation="horizontal" className="rounded-lg border border-border p-4">
        <FieldContent>
          <FieldLabel htmlFor="settings-keep-running">Keep running when I close the window</FieldLabel>
          <FieldDescription id="settings-keep-running-help">
            FootConnect stays next to the clock and tells you about new requests. When off, closing the window quits.
          </FieldDescription>
        </FieldContent>
        <Switch
          id="settings-keep-running"
          checked={keepRunning}
          onCheckedChange={changeKeepRunning}
          aria-describedby="settings-keep-running-help"
        />
      </Field>
      <Field orientation="horizontal" className="rounded-lg border border-border p-4">
        <FieldContent>
          <FieldLabel htmlFor="settings-start-with-windows">Start with Windows</FieldLabel>
          <FieldDescription id="settings-start-with-windows-help">
            FootConnect opens when you sign in to this PC.
          </FieldDescription>
        </FieldContent>
        <Switch
          id="settings-start-with-windows"
          checked={startWithWindows ?? false}
          disabled={startWithWindows === null}
          onCheckedChange={(next) => void changeStartWithWindows(next)}
          aria-describedby="settings-start-with-windows-help"
        />
      </Field>
    </FieldGroup>
  );
}
