import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Shield } from "lucide-react-native";

/** Shown in place of window controls to a Player who isn't the Team's Captain. */
function CaptainOnlyAlert() {
  return (
    <Alert icon={Shield}>
      <AlertTitle>Captain-only control</AlertTitle>
      <AlertDescription>
        You're viewing availability in read-only mode. Only the Team's Captain can create or close windows.
      </AlertDescription>
    </Alert>
  );
}

export { CaptainOnlyAlert };
