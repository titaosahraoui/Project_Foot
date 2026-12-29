import { colors } from "@footconnect/ui";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Text } from "@/components/ui/text";

/** A grey button for something that isn't switched on yet: "Coming soon", or nothing while the app checks. */
export function SoonButton({ label, soon, icon }: { label: string; soon: boolean; icon?: ReactNode }) {
  return (
    <View
      accessible
      role="button"
      accessibilityLabel={soon ? `${label}, coming soon` : label}
      aria-disabled
      className="min-h-12 flex-row flex-wrap content-center items-center justify-center gap-x-2.5 border px-4 py-2"
      style={{ borderRadius: 14, backgroundColor: colors.surfaceContainerHigh, borderColor: colors.borderDefault }}
    >
      {icon ? <View style={{ opacity: 0.38 }}>{icon}</View> : null}
      <Text className="text-muted-foreground text-base">{label}</Text>
      {soon ? <Text className="text-text-secondary text-xs">Coming soon</Text> : null}
    </View>
  );
}
