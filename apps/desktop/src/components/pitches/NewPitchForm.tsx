import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { CreatePitchInput, MatchFormat } from "@footconnect/shared";
import { DiscardChangesDialog } from "@/components/forms/DiscardChangesDialog";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { api } from "@/lib/api";
import { getFormatBadge } from "@/lib/formatPitch";
import { problemFor } from "@/lib/formProblems";
import {
  checkNewPitch,
  DURATION_OPTIONS,
  durationLabel,
  FORMAT_OPTIONS,
  nextGameOptionRow,
  type GameOptionRow,
  type NewPitchForm as NewPitchFormValues,
} from "@/lib/pitchForm";
import { invalidatePitchQueries } from "@/lib/pitchQueries";
import { BookingRuleFields } from "./BookingRuleFields";
import { PitchInfoFields } from "./PitchInfoFields";

export const INITIAL_NEW_PITCH: NewPitchFormValues = {
  name: "",
  description: "",
  address: "",
  city: "Algiers",
  mapPosition: "",
  surface: "ARTIFICIAL_TURF",
  amenities: [],
  bufferMinutes: 0,
  leadTimeMinutes: 120,
  gameOptions: [{ key: "1", format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "" }],
};

interface NewPitchFormProps {
  form: NewPitchFormValues;
  onChange: (next: NewPitchFormValues | ((prev: NewPitchFormValues) => NewPitchFormValues)) => void;
}

/** The New Pitch form: what and where the Pitch is, its Booking rules and its Game Options. */
export function NewPitchForm({ form, onChange: setForm }: NewPitchFormProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [attempted, setAttempted] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const nextRowKey = useRef(2);
  const summaryRef = useRef<HTMLDivElement>(null);

  const check = checkNewPitch(form);
  const problems = attempted && !check.ok ? check.problems : [];

  const createMutation = useMutation({
    mutationFn: (input: CreatePitchInput) => api.createPitch(input),
    onSuccess: async (pitch) => {
      await invalidatePitchQueries(queryClient, pitch.id);
      toast.success(`${pitch.name} is created. Set its Operating Hours so Players can book it.`);
      await navigate({ to: "/pitches/$id", params: { id: pitch.id }, search: { tab: "operating-hours-closures" } });
    },
  });

  function update(patch: Partial<NewPitchFormValues>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function updateRow(key: string, patch: Partial<Omit<GameOptionRow, "key">>) {
    setForm((prev) => ({ ...prev, gameOptions: prev.gameOptions.map((row) => (row.key === key ? { ...row, ...patch } : row)) }));
  }

  function addRow() {
    const key = String(nextRowKey.current++);
    setForm((prev) => ({ ...prev, gameOptions: [...prev.gameOptions, nextGameOptionRow(prev.gameOptions, key)] }));
    requestAnimationFrame(() => document.getElementById(`option-price-${key}`)?.focus());
  }

  function removeRow(key: string) {
    setForm((prev) => ({ ...prev, gameOptions: prev.gameOptions.filter((row) => row.key !== key) }));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    createMutation.reset();
    if (!check.ok) {
      if (check.problems.length > 1) requestAnimationFrame(() => summaryRef.current?.focus());
      else document.getElementById(check.problems[0]?.field ?? "")?.focus();
      return;
    }
    createMutation.mutate(check.input);
  }

  function onCancel() {
    if (JSON.stringify(form) === JSON.stringify(INITIAL_NEW_PITCH)) void navigate({ to: "/pitches" });
    else setConfirmDiscard(true);
  }

  const formats = [...new Set(form.gameOptions.map((row) => row.format))].map((f) => getFormatBadge(f));
  const addProblem = problemFor(problems, "add-option");

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-8">
      <FormErrorSummary ref={summaryRef} problems={problems} action="create this Pitch" />

      <PitchInfoFields value={form} onChange={update} idPrefix="new-pitch" problems={problems} />

      <FieldSet>
        <FieldLegend>Booking rules</FieldLegend>
        <BookingRuleFields
          idPrefix="new-pitch"
          bufferMinutes={form.bufferMinutes}
          leadTimeMinutes={form.leadTimeMinutes}
          onBufferChange={(bufferMinutes) => update({ bufferMinutes })}
          onLeadTimeChange={(leadTimeMinutes) => update({ leadTimeMinutes })}
        />
      </FieldSet>

      <FieldSet>
        <FieldLegend>Game Options</FieldLegend>
        <FieldDescription>What Teams can book: a Format, a length and a fixed price, paid at the venue.</FieldDescription>
        <ol className="flex flex-col gap-3">
          {form.gameOptions.map((row, index) => {
            const formatProblem = problemFor(problems, `option-format-${row.key}`);
            const priceProblem = problemFor(problems, `option-price-${row.key}`);
            return (
              <li key={row.key} className="flex flex-col gap-2 rounded-lg border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">Game Option {index + 1}</span>
                  {form.gameOptions.length > 1 && (
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove Game Option ${index + 1}`} onClick={() => removeRow(row.key)}>
                      <Trash2 aria-hidden />
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field data-invalid={!!formatProblem}>
                    <FieldLabel htmlFor={`option-format-${row.key}`}>Format</FieldLabel>
                    <NativeSelect
                      id={`option-format-${row.key}`}
                      className="w-full"
                      value={row.format}
                      onChange={(e) => updateRow(row.key, { format: e.target.value as MatchFormat })}
                      aria-invalid={!!formatProblem}
                      aria-describedby={formatProblem ? `option-format-${row.key}-error` : undefined}
                    >
                      {FORMAT_OPTIONS.map((option) => (
                        <NativeSelectOption key={option.value} value={option.value}>
                          {option.label}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field>
                    <FieldLabel htmlFor={`option-duration-${row.key}`}>Length</FieldLabel>
                    <NativeSelect
                      id={`option-duration-${row.key}`}
                      className="w-full"
                      value={row.durationMinutes}
                      onChange={(e) => updateRow(row.key, { durationMinutes: Number(e.target.value) })}
                    >
                      {DURATION_OPTIONS.map((minutes) => (
                        <NativeSelectOption key={minutes} value={minutes}>
                          {durationLabel(minutes)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Field data-invalid={!!priceProblem}>
                    <FieldLabel htmlFor={`option-price-${row.key}`}>Price</FieldLabel>
                    <InputGroup>
                      <InputGroupInput
                        id={`option-price-${row.key}`}
                        inputMode="numeric"
                        autoComplete="off"
                        value={row.priceDzd}
                        onChange={(e) => updateRow(row.key, { priceDzd: e.target.value })}
                        aria-invalid={!!priceProblem}
                        aria-describedby={priceProblem ? `option-price-${row.key}-error` : undefined}
                        className="tabular-nums"
                      />
                      <InputGroupAddon align="inline-end">
                        <InputGroupText>DZD</InputGroupText>
                      </InputGroupAddon>
                    </InputGroup>
                  </Field>
                </div>
                {formatProblem && <FieldError id={`option-format-${row.key}-error`}>{formatProblem}</FieldError>}
                {priceProblem && <FieldError id={`option-price-${row.key}-error`}>{priceProblem}</FieldError>}
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col items-start gap-2">
          <Button
            id="add-option"
            type="button"
            variant="outline"
            onClick={addRow}
            aria-invalid={!!addProblem}
            aria-describedby={addProblem ? "add-option-error" : undefined}
          >
            <Plus aria-hidden />
            Add Game Option
          </Button>
          {addProblem && <FieldError id="add-option-error">{addProblem}</FieldError>}
          {formats.length > 0 && <p className="text-sm text-muted-foreground">This Pitch will host {formats.join(", ")}.</p>}
        </div>
      </FieldSet>

      {createMutation.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {createMutation.error instanceof Error && createMutation.error.message ? createMutation.error.message : "The Pitch could not be created. Try again."}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex flex-col gap-3 border-t border-border pt-5">
        <p className="text-sm text-muted-foreground">Next, you set Operating Hours. Players can't book until you do.</p>
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="h-10" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" className="h-10" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Creating Pitch" : "Create Pitch"}
          </Button>
        </div>
      </div>

      <DiscardChangesDialog
        open={confirmDiscard}
        title="Discard this new Pitch?"
        onKeepEditing={() => setConfirmDiscard(false)}
        onDiscard={() => {
          setConfirmDiscard(false);
          void navigate({ to: "/pitches" });
        }}
      />
    </form>
  );
}
