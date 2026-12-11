import { useRef, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { PitchDetail, UpdatePitchInput } from "@footconnect/shared";
import { FormErrorSummary } from "@/components/forms/FormErrorSummary";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { checkPitchDetails, formatMapPosition, type PitchDetailsForm } from "@/lib/pitchForm";
import { invalidatePitchQueries } from "@/lib/pitchQueries";
import { PitchInfoFields } from "./PitchInfoFields";

function formFromPitch(pitch: PitchDetail): PitchDetailsForm {
  return {
    name: pitch.name,
    description: pitch.description ?? "",
    address: pitch.address,
    city: pitch.city,
    mapPosition: formatMapPosition(pitch.lat, pitch.lng),
    surface: pitch.surface,
    amenities: pitch.amenities ?? [],
    isActive: pitch.isActive,
  };
}

/** The Details tab: what and where the Pitch is, and whether it is open to Players. */
export function PitchDetailsEditor({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<PitchDetailsForm>(() => formFromPitch(pitch));
  const [attempted, setAttempted] = useState(false);
  const summaryRef = useRef<HTMLDivElement>(null);

  const check = checkPitchDetails(form);
  const problems = attempted && !check.ok ? check.problems : [];

  const updateMutation = useMutation({
    mutationFn: (input: UpdatePitchInput) => api.updatePitch(pitch.id, input),
    onSuccess: async () => {
      toast.success("Pitch details saved.");
      await invalidatePitchQueries(queryClient, pitch.id);
    },
  });

  function update(patch: Partial<PitchDetailsForm>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    updateMutation.reset();
    if (!check.ok) {
      if (check.problems.length > 1) requestAnimationFrame(() => summaryRef.current?.focus());
      else document.getElementById(check.problems[0]?.field ?? "")?.focus();
      return;
    }
    updateMutation.mutate(check.input);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-3xl flex-col gap-8">
      <FormErrorSummary ref={summaryRef} problems={problems} action="save the Pitch details" />

      <Field orientation="horizontal" className="rounded-lg border border-border p-4">
        <FieldContent>
          <FieldLabel htmlFor="pitch-details-active">Open to Players</FieldLabel>
          <FieldDescription id="pitch-details-active-help">When off, the Pitch is hidden and no one can book it.</FieldDescription>
        </FieldContent>
        <Switch
          id="pitch-details-active"
          checked={form.isActive}
          onCheckedChange={(isActive) => update({ isActive })}
          aria-describedby="pitch-details-active-help"
        />
      </Field>

      <PitchInfoFields value={form} onChange={update} idPrefix="pitch-details" problems={problems} />

      {updateMutation.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {updateMutation.error instanceof Error && updateMutation.error.message
              ? updateMutation.error.message
              : "The Pitch details could not be saved. Try again."}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex justify-end">
        <Button type="submit" className="h-10" disabled={updateMutation.isPending}>
          {updateMutation.isPending ? "Saving" : "Save Pitch details"}
        </Button>
      </div>
    </form>
  );
}
