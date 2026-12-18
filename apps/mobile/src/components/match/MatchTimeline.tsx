import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { Circle, CircleCheck } from "lucide-react-native";
import { View } from "react-native";
import type { TimelineStep } from "../../lib/match-page";

/** The match's short story, one row per step: done steps are ticked, the rest wait. */
function MatchTimeline({ steps }: { steps: readonly TimelineStep[] }) {
  return (
    <View className="gap-3">
      {steps.map((step) => (
        <View
          key={step.label}
          accessible
          accessibilityLabel={[step.label, step.when, step.done ? "done" : "not yet"]
            .filter(Boolean)
            .join(", ")}
          className="flex-row items-start gap-3"
        >
          <Icon
            as={step.done ? CircleCheck : Circle}
            aria-hidden
            className={cn("mt-0.5 size-4", step.done ? "text-success" : "text-muted-foreground")}
          />
          <View className="flex-1 gap-0.5">
            <Text
              className={cn("text-base", step.done ? "text-foreground" : "text-text-secondary")}
            >
              {step.label}
            </Text>
            {step.when ? (
              <Text className="text-text-secondary text-sm tabular-nums">{step.when}</Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

export { MatchTimeline };
