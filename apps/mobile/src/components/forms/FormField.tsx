import { Label } from '@/components/ui/label';
import { Text } from '@/components/ui/text';
import * as React from 'react';
import { View } from 'react-native';

/**
 * A label above a control, with its description and error. It does not clone or change its
 * children. The code that composes the form ties the control to the label: it gives the control
 * `aria-labelledby={nativeID}` (the same `nativeID` it gave this field) and `aria-invalid` when
 * `error` is set.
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
      <View className="flex-row items-center gap-2">
        <Label nativeID={nativeID}>{label}</Label>
        {optional ? <Text className="text-muted-foreground text-sm">Optional</Text> : null}
      </View>
      {children}
      {description ? <Text className="text-muted-foreground text-sm">{description}</Text> : null}
      {error ? (
        <Text accessibilityLiveRegion="polite" className="text-destructive text-sm">
          {error}
        </Text>
      ) : null}
    </View>
  );
}

export { FormField };
