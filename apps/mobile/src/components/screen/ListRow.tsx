import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import * as React from "react";
import { Pressable, View } from "react-native";
import { statusStyle, type StatusKind } from "../../lib/status-words";
import { StatusBadge } from "./StatusBadge";

/**
 * One row, and one tap target: the whole row is the pressable, never a button inside it.
 * The meta line joins its parts with " · "; the accessible label joins the title, the status
 * word and the meta with ", ".
 */
function ListRow({
  title,
  meta,
  leading,
  trailing,
  status,
  onPress,
  disabledReason,
}: {
  title: string;
  meta?: readonly string[];
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  status?: { kind: StatusKind; label?: string };
  onPress?: () => void;
  disabledReason?: string;
}) {
  const disabled = disabledReason !== undefined;
  const statusWord = status ? (status.label ?? statusStyle(status.kind).label) : undefined;
  const label = [title, statusWord, disabledReason, ...(meta ?? [])]
    .filter((part): part is string => Boolean(part))
    .join(", ");
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled || !onPress}
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      className={cn(
        "min-h-14 flex-row items-center gap-3 py-3",
        disabled && "opacity-50",
        onPress && !disabled && "active:opacity-70",
      )}
    >
      {leading}
      <View className="flex-1 gap-1">
        <Text numberOfLines={2} className="font-sans-medium text-foreground text-base">
          {title}
        </Text>
        {disabledReason ? <Text className="text-muted-foreground text-sm">{disabledReason}</Text> : null}
        {status ? <StatusBadge kind={status.kind} label={status.label} /> : null}
        {meta && meta.length > 0 ? (
          <Text className="text-muted-foreground text-sm tabular-nums">{meta.join(" · ")}</Text>
        ) : null}
      </View>
      {trailing}
    </Pressable>
  );
}

export { ListRow };
