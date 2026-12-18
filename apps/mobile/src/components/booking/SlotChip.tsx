import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { Pressable } from "react-native";

/** A Slot's start time, 44 pt high. The chosen one has a lime ring. */
function SlotChip({
  time,
  label,
  selected,
  onPress,
}: {
  time: string;
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      aria-selected={selected}
      className={cn(
        "bg-card min-h-11 flex-1 items-center justify-center rounded-lg border px-2 active:opacity-70",
        selected ? "border-primary border-2" : "border-border",
      )}
    >
      <Text
        className={cn(
          "text-base tabular-nums",
          selected ? "font-sans-semibold text-foreground" : "text-foreground",
        )}
      >
        {time}
      </Text>
    </Pressable>
  );
}

export { SlotChip };
