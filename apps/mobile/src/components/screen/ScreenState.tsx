import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import * as React from "react";
import { AccessibilityInfo, Platform, View } from "react-native";

const ERROR_MESSAGE = "Couldn't load this. Check your connection and try again.";

/**
 * A screen's loading, error or empty state. Loading shows skeletons shaped like the content,
 * an error offers Retry, and an empty state names the next step.
 */
function ScreenState({
  state,
  skeleton,
  title,
  message,
  action,
  onRetry,
}: {
  state: "loading" | "error" | "empty";
  skeleton?: React.ReactNode;
  title?: string;
  message?: string;
  action?: { label: string; onPress: () => void };
  onRetry?: () => void;
}) {
  const errorText = message ?? ERROR_MESSAGE;
  // Android reads the live region below. iOS needs an explicit announcement.
  React.useEffect(() => {
    if (state === "error" && Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibilityWithOptions(errorText, { queue: true });
    }
  }, [state, errorText]);

  if (state === "loading") {
    return (
      <View accessibilityLabel="Loading" accessibilityState={{ busy: true }} className="gap-3">
        {skeleton ?? (
          <>
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </>
        )}
      </View>
    );
  }

  if (state === "error") {
    return (
      <View accessibilityLiveRegion="polite" className="items-start gap-3 py-4">
        <Text className="text-foreground text-base">{errorText}</Text>
        {onRetry ? (
          <Button variant="outline" className="h-auto min-h-11" onPress={onRetry}>
            <Text>Retry</Text>
          </Button>
        ) : null}
      </View>
    );
  }

  return (
    <View className="gap-3 py-4">
      {title ? (
        <Text accessibilityRole="header" className="font-sans-semibold text-foreground text-lg">
          {title}
        </Text>
      ) : null}
      {message ? <Text className="text-text-secondary text-base">{message}</Text> : null}
      {action ? (
        <Button className="h-auto min-h-12 w-full" onPress={action.onPress}>
          <Text>{action.label}</Text>
        </Button>
      ) : null}
    </View>
  );
}

export { ScreenState };
