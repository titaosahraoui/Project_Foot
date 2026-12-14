import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react-native";
import { CircleCheck, CircleX, Clock, PenLine, ShieldCheck, TriangleAlert } from "lucide-react-native";
import { View } from "react-native";
import {
  statusStyle,
  type StatusIconName,
  type StatusKind,
  type StatusTone,
} from "../../lib/status-words";

const ICONS: Record<StatusIconName, LucideIcon> = {
  clock: Clock,
  "circle-check": CircleCheck,
  "pen-line": PenLine,
  "shield-check": ShieldCheck,
  "triangle-alert": TriangleAlert,
  "circle-x": CircleX,
};

const TONE_TEXT: Record<StatusTone, string> = {
  warning: "text-warning",
  success: "text-success",
  destructive: "text-destructive",
  muted: "text-muted-foreground",
};

/**
 * A status as a word plus an icon, never colour alone. The only way the app shows a status.
 * The icon is hidden from screen readers, so the word is read once.
 */
function StatusBadge({ kind, label }: { kind: StatusKind; label?: string }) {
  const style = statusStyle(kind);
  const tone = TONE_TEXT[style.tone];
  return (
    <View className="flex-row items-center gap-1.5">
      <Icon as={ICONS[style.icon]} aria-hidden className={cn("size-4", tone)} />
      <Text className={cn("font-sans-medium text-sm", tone)}>{label ?? style.label}</Text>
    </View>
  );
}

export { StatusBadge };
