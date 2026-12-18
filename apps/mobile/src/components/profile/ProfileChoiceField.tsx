import { ChoiceSelect, FormField } from "@/components/forms";

/** A choice that may be left unset, as a labelled Select. "Not set" stands for null. */
export function ProfileChoiceField<T extends string>({
  label,
  nativeID,
  value,
  choices,
  error,
  onChange,
}: {
  label: string;
  nativeID: string;
  value: T | null;
  choices: readonly { label: string; value: T | null }[];
  error?: string;
  onChange: (value: T | null) => void;
}) {
  return (
    <FormField label={label} nativeID={nativeID} optional error={error}>
      <ChoiceSelect
        nativeID={nativeID}
        label={label}
        choices={choices.map((c) => ({ value: c.value ?? "", label: c.label }))}
        value={value ?? ""}
        onChange={(next) => onChange(next === "" ? null : (next as T))}
        invalid={Boolean(error)}
      />
    </FormField>
  );
}
