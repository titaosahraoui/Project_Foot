import { Text } from "@/components/ui/text";
import * as React from "react";
import { View } from "react-native";

/** A tab's large title, in Barlow Condensed at 32, with an optional badge and actions on the right. */
function LargeTitle({
  title,
  badge,
  actions,
}: {
  title: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <View className="flex-row items-center gap-3">
      <View className="flex-1 flex-row flex-wrap items-center gap-2">
        <Text accessibilityRole="header" className="font-heading text-foreground text-[32px] leading-10">
          {title}
        </Text>
        {badge}
      </View>
      {actions ? <View className="flex-row items-center gap-2">{actions}</View> : null}
    </View>
  );
}

export { LargeTitle };
