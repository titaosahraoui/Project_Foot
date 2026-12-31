import { useRef, useState } from "react";
import { BOOKING_MESSAGE_MAX_LENGTH } from "@footconnect/shared";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";

/** A reason the Teams get. `check` sends the focus to it when it's missing. */
export function useReason() {
  const [typed, setTyped] = useState("");
  const [tried, setTried] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const text = typed.trim();
  return {
    text,
    check: () => {
      setTried(true);
      if (!text) ref.current?.focus();
      return text !== "";
    },
    field: { ref, value: typed, problem: tried && !text ? "Give a reason." : null, onChange: setTyped },
  };
}

export function ReasonField({ label, problem, onChange, ...field }: { label: string } & ReturnType<typeof useReason>["field"]) {
  return (
    <Field data-invalid={!!problem}>
      <FieldLabel htmlFor="command-reason">{label}</FieldLabel>
      <Textarea
        id="command-reason"
        rows={3}
        maxLength={BOOKING_MESSAGE_MAX_LENGTH}
        aria-invalid={!!problem}
        aria-describedby={problem ? "command-reason-error" : undefined}
        onChange={(e) => onChange(e.target.value)}
        {...field}
      />
      {problem && <FieldError id="command-reason-error">{problem}</FieldError>}
    </Field>
  );
}
