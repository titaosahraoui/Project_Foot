import { Button, SoonButton } from "@/components/stadium";
import { Bell } from "lucide-react-native";
import { usePushState } from "../../lib/use-push";

/** Opens Profile → Notifications. Grey until push is switched on for this kind of phone. */
export function NotificationsButton({ onPress }: { onPress: () => void }) {
  const state = usePushState();
  if (state === "soon" || state === "checking") return <SoonButton label="Notifications" soon={state === "soon"} />;
  return <Button variant="outline" label="Notifications" icon={Bell} onPress={onPress} />;
}
