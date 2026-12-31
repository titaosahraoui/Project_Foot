import { Label } from "@/components/ui/label";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import * as React from "react";
import { View } from "react-native";

/**
 * A label above a control, with its description and error. It does not clone or change its
 * children. The code that composes the form ties the control to the label: it gives the control
 * `aria-labelledby={nativeID}` (Android), `accessibilityLabel` (iOS ignores `aria-labelledby`)
 * and `aria-invalid` when `error` is set.
 *
 * The error's live region stays mounted and only its content changes, because Android announces
 * reliably only in a region that is already on screen. `collapsable={false}` keeps Fabric from
 * flattening the empty View away. While empty it takes back the parent's gap, so the layout does
 * not move.
 */
function FormField({
  label,
  nativeID,
  optional,
  description,
  error,
  children,
}: {
  label: string;
  nativeID: string;
  optional?: boolean;
  description?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <View className="gap-2">
      <View className="flex-row flex-wrap items-center gap-x-2">
        <Label nativeID={nativeID}>{label}</Label>
        {optional ? <Text className="text-muted-foreground text-sm">Optional</Text> : null}
      </View>
      {children}
      {description ? <Text className="text-muted-foreground text-sm">{description}</Text> : null}
      <View accessibilityLiveRegion="polite" collapsable={false} className={cn(!error && "-mt-2")}>
        {error ? <Text className="text-destructive text-sm">{error}</Text> : null}
      </View>
    </View>
  );
}

export { FormField };
