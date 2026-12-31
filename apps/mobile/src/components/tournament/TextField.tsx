import { FormField } from "@/components/forms";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import * as React from "react";
import { Platform } from "react-native";

/** A labelled text field of the Host's forms, named for a screen reader on both platforms. */
export function TextField({
  label,
  nativeID,
  multiline = false,
  optional,
  description,
  error,
  ...input
}: {
  label: string;
  nativeID: string;
  multiline?: boolean;
  optional?: boolean;
  description?: string;
  error?: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  keyboardType?: "number-pad";
  editable?: boolean;
}) {
  const props = {
    ...input,
    "aria-labelledby": nativeID,
    accessibilityLabel: Platform.OS === "ios" ? [label, optional && "optional"].filter(Boolean).join(", ") : undefined,
    "aria-invalid": error ? true : undefined,
    placeholderTextColorClassName: "accent-muted-foreground",
  };
  return (
    <FormField label={label} nativeID={nativeID} optional={optional} description={description} error={error}>
      {multiline ? (
        <Textarea {...props} className={cn(error && "border-destructive")} />
      ) : (
        <Input {...props} className={cn("h-auto min-h-12", error && "border-destructive")} />
      )}
    </FormField>
  );
}
