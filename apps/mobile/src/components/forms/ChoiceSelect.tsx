import * as React from "react";
import { Platform } from "react-native";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Choice } from "../../lib/matchmaking-forms";
import { useOccupied } from "../../lib/player-activity";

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
  useOccupied(open);
  const selected = choices.find((c) => c.value === value);
  return (
    <Select
      value={selected ? { value: selected.value, label: selected.label } : undefined}
      onOpenChange={setOpen}
      onValueChange={(option) => option && onChange(option.value)}
    >
      <SelectTrigger
        aria-labelledby={nativeID}
        accessibilityLabel={Platform.OS === "ios" ? label : undefined}
        aria-invalid={invalid}
        className="text-foreground h-11 w-full"
      >
        <SelectValue placeholder="Choose" />
      </SelectTrigger>
      <SelectContent portalHost={portalHost} className="max-h-72">
        <SelectGroup>
          {choices.map((c) => (
            <SelectItem key={c.value} value={c.value} label={c.label} />
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

export { ChoiceSelect };
