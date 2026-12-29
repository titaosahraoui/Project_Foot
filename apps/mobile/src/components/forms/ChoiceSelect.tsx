import type { TriggerRef } from "@rn-primitives/select";
import * as React from "react";
import { type LayoutChangeEvent, Platform, ScrollView } from "react-native";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Choice } from "../../lib/matchmaking-forms";
import { useDialogOpen } from "../../lib/player-activity";

/** `max-h-72` in points, to centre the chosen row. */
const LIST_HEIGHT = 288;

/**
 * The list's scroll area on native, opened at the chosen row. Radix scrolls by itself on web,
 * but the native Select's viewport is an empty fragment, so long lists would spill over the page.
 */
function ChoiceList({ choices, value }: { choices: readonly Choice[]; value: string }) {
  const scroll = React.useRef<React.ComponentRef<typeof ScrollView>>(null);
  const showChosen = ({ nativeEvent: { layout } }: LayoutChangeEvent) =>
    scroll.current?.scrollTo({
      y: Math.max(0, layout.y - (LIST_HEIGHT - layout.height) / 2),
      animated: false,
    });
  const native = Platform.OS !== "web";
  const items = (
    <SelectGroup>
      {choices.map((c) => (
        <SelectItem
          key={c.value}
          value={c.value}
          label={c.label}
          onLayout={native && c.value === value ? showChosen : undefined}
        />
      ))}
    </SelectGroup>
  );
  if (!native) return items;
  return (
    <ScrollView ref={scroll} className="max-h-72" bounces={false} keyboardShouldPersistTaps="handled">
      {items}
    </ScrollView>
  );
}

/**
 * A Select over a list of choices, named by its FormField's label. The trigger gets
 * `text-foreground` because on web Radix drops the value's class and the text turns black.
 */
function ChoiceSelect({
  nativeID,
  label,
  choices,
  value,
  onChange,
  invalid,
  portalHost,
}: {
  nativeID: string;
  label: string;
  choices: readonly Choice[];
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  portalHost?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const trigger = React.useRef<TriggerRef>(null);
  useDialogOpen(open, () => trigger.current?.close());
  const selected = choices.find((c) => c.value === value);
  return (
    <Select
      value={selected ? { value: selected.value, label: selected.label } : undefined}
      onOpenChange={setOpen}
      onValueChange={(option) => option && onChange(option.value)}
    >
      <SelectTrigger
        ref={trigger}
        aria-labelledby={nativeID}
        accessibilityLabel={Platform.OS === "ios" ? label : undefined}
        aria-invalid={invalid}
        className="text-foreground h-11 w-full"
      >
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent portalHost={portalHost} className="web:max-h-72">
        <ChoiceList choices={choices} value={value} />
      </SelectContent>
    </Select>
  );
}

export { ChoiceSelect };
