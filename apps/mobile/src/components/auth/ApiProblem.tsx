import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { colors } from "@footconnect/ui";
import { CircleAlert } from "lucide-react-native";
import * as React from "react";
import { View } from "react-native";

/**
 * What the API said went wrong, as a red panel with an icon, a title and the message. Its live
 * region stays mounted and only its content changes, so Android announces it; iOS is told by
 * the screen with `announceForAccessibilityWithOptions`.
 */
export function ApiProblem({ title, message }: { title?: string; message?: string }) {
  return (
    <View accessibilityLiveRegion="polite" collapsable={false} className={message ? undefined : "-mt-3.5"}>
      {message ? (
        <View
          accessible
          accessibilityLabel={title ? `${title}. ${message}` : message}
          className="flex-row gap-3 rounded-xl border p-3.5"
          style={{ borderColor: colors.loss, backgroundColor: colors.lossBg }}
        >
          <Icon as={CircleAlert} aria-hidden color={colors.loss} size={20} />
          <View className="flex-1 gap-0.5">
            {title ? <Text className="font-sans-semibold text-foreground text-base">{title}</Text> : null}
            <Text className="text-muted-foreground text-sm">{message}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** A neutral notice in the same place, such as "You were signed out". */
export function Notice({ message }: { message: string | null }) {
  return message ? <Text className="text-muted-foreground text-center text-sm">{message}</Text> : null;
}
