import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import type { CreatePitchInput, MatchFormat } from "@footconnect/shared";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { DURATION_OPTIONS, FORMAT_OPTIONS, buildCreatePitchInput, type GameOptionRow, type NewPitchForm as NewPitchFormValues } from "@/lib/pitchForm";
import { invalidatePitchQueries } from "@/lib/pitchQueries";
import { cn } from "@/lib/utils";
import { BookingRuleFields } from "./BookingRuleFields";
import { FormBanner } from "./FormBanner";
import { PitchInfoFields } from "./PitchInfoFields";
import { FIELD_LABEL_CLASS, SECTION_CLASS, SECTION_TITLE_CLASS, SELECT_CLASS } from "./pitchFieldStyles";

const INITIAL_FORM: NewPitchFormValues = {
  name: "",
  description: "",
  address: "",
  city: "Algiers",
  lat: "36.7538",
  lng: "3.0588",
  surface: "ARTIFICIAL_TURF",
  amenities: ["SHOWERS", "LIGHTING", "PARKING"],
  bufferMinutes: 0,
  leadTimeMinutes: 120,
  gameOptions: [{ key: "1", format: "SEVEN_A_SIDE", durationMinutes: 60, priceDzd: "4000" }],
};

/** The New Pitch form: the Pitch's details, its Booking rules and one or more Game Options; on success, the Pitch page. */
export function NewPitchForm() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<NewPitchFormValues>(INITIAL_FORM);
  const [error, setError] = useState<string | null>(null);
  const nextRowKey = useRef(2);

  const createMutation = useMutation({
    mutationFn: (input: CreatePitchInput) => api.createPitch(input),
    onSuccess: async (pitch) => {
      await invalidatePitchQueries(queryClient, pitch.id);
      await navigate({ to: "/pitches/$id", params: { id: pitch.id } });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Failed to create Pitch."),
  });

  function update(patch: Partial<NewPitchFormValues>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function updateRow(key: string, patch: Partial<Omit<GameOptionRow, "key">>) {
    setForm((prev) => ({ ...prev, gameOptions: prev.gameOptions.map((row) => (row.key === key ? { ...row, ...patch } : row)) }));
  }

  function addRow() {
    const key = String(nextRowKey.current++);
    setForm((prev) => ({ ...prev, gameOptions: [...prev.gameOptions, { key, format: "FIVE_A_SIDE", durationMinutes: 60, priceDzd: "3000" }] }));
  }

  function removeRow(key: string) {
    setForm((prev) => (prev.gameOptions.length <= 1 ? prev : { ...prev, gameOptions: prev.gameOptions.filter((row) => row.key !== key) }));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const result = buildCreatePitchInput(form);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    createMutation.mutate(result.input);
  }

  return (
    <>
      <FormBanner kind="error" message={error} />

      <form onSubmit={onSubmit} className="space-y-6">
        <section className={SECTION_CLASS} aria-labelledby="new-pitch-details-title">
          <h3 id="new-pitch-details-title" className={`${SECTION_TITLE_CLASS} border-b border-border pb-2`}>
            1. Pitch Details
          </h3>
          <PitchInfoFields value={form} onChange={update} idPrefix="new-pitch" />
        </section>

        <section className={SECTION_CLASS} aria-labelledby="new-pitch-rules-title">
          <h3 id="new-pitch-rules-title" className={`${SECTION_TITLE_CLASS} border-b border-border pb-2`}>
            2. Booking Settings (Buffer &amp; Lead Time)
          </h3>
          <BookingRuleFields
            idPrefix="new-pitch"
            bufferMinutes={form.bufferMinutes}
            leadTimeMinutes={form.leadTimeMinutes}
            onBufferChange={(bufferMinutes) => update({ bufferMinutes })}
            onLeadTimeChange={(leadTimeMinutes) => update({ leadTimeMinutes })}
          />
        </section>

        <section className={SECTION_CLASS} aria-labelledby="new-pitch-options-title">
          <div className="flex items-center justify-between gap-4 border-b border-border pb-2">
            <div>
              <h3 id="new-pitch-options-title" className={SECTION_TITLE_CLASS}>
                3. Game Options
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Each Pitch needs at least one Game Option to be visible to Players. You can add more now or later.
              </p>
            </div>
            <Button type="button" variant="outline" onClick={addRow}>
              + Add Option
            </Button>
          </div>

          <div className="space-y-3">
            {form.gameOptions.map((row, index) => (
              <fieldset key={row.key} className="space-y-3 rounded-lg border border-border bg-muted/20 p-3.5">
                <div className="flex items-center justify-between">
                  <legend className="font-mono text-xs font-bold tracking-wider text-foreground uppercase">Option {index + 1}</legend>
                  {form.gameOptions.length > 1 && (
                    <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={() => removeRow(row.key)}>
                      Remove ✕
                    </Button>
                  )}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div>
                    <label htmlFor={`option-format-${row.key}`} className={FIELD_LABEL_CLASS}>
                      Format *
                    </label>
                    <select
                      id={`option-format-${row.key}`}
                      value={row.format}
                      onChange={(e) => updateRow(row.key, { format: e.target.value as MatchFormat })}
                      className={SELECT_CLASS}
                    >
                      {FORMAT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`option-duration-${row.key}`} className={FIELD_LABEL_CLASS}>
                      Duration *
                    </label>
                    <select
                      id={`option-duration-${row.key}`}
                      value={row.durationMinutes}
                      onChange={(e) => updateRow(row.key, { durationMinutes: Number(e.target.value) })}
                      className={SELECT_CLASS}
                    >
                      {DURATION_OPTIONS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes} min
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`option-price-${row.key}`} className={FIELD_LABEL_CLASS}>
                      Price (DZD) *
                    </label>
                    <Input
                      id={`option-price-${row.key}`}
                      type="number"
                      min="0"
                      step="100"
                      required
                      placeholder="4000"
                      value={row.priceDzd}
                      onChange={(e) => updateRow(row.key, { priceDzd: e.target.value })}
                      className="h-11 font-mono"
                    />
                  </div>
                </div>
              </fieldset>
            ))}
          </div>
        </section>

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Link to="/pitches" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "min-h-11")}>
            Cancel
          </Link>
          <Button type="submit" size="lg" className="min-h-11" disabled={createMutation.isPending}>
            {createMutation.isPending ? "Creating Pitch..." : "Create Pitch"}
          </Button>
        </div>
      </form>
    </>
  );
}
