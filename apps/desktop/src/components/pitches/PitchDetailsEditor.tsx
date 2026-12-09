import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PitchDetail, UpdatePitchInput } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/api";
import { buildPitchDetailsUpdate, type PitchDetailsForm } from "@/lib/pitchForm";
import { invalidatePitchQueries } from "@/lib/pitchQueries";
import { FormBanner } from "./FormBanner";
import { PitchInfoFields } from "./PitchInfoFields";
import { SECTION_CLASS } from "./pitchFieldStyles";
import { useSaveMessage } from "./useSaveMessage";

function formFromPitch(pitch: PitchDetail): PitchDetailsForm {
  return {
    name: pitch.name,
    description: pitch.description ?? "",
    address: pitch.address,
    city: pitch.city,
    lat: String(pitch.lat),
    lng: String(pitch.lng),
    surface: pitch.surface,
    amenities: pitch.amenities ?? [],
    isActive: pitch.isActive,
  };
}

/** The Details tab: the Pitch's public information, location and active flag. */
export function PitchDetailsEditor({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<PitchDetailsForm>(() => formFromPitch(pitch));
  const message = useSaveMessage();

  const updateMutation = useMutation({
    mutationFn: (input: UpdatePitchInput) => api.updatePitch(pitch.id, input),
    onSuccess: async () => {
      message.succeed("Pitch details updated successfully.");
      await invalidatePitchQueries(queryClient, pitch.id);
    },
    onError: (err) => message.fail(err instanceof Error && err.message ? err.message : "Failed to update pitch details."),
  });

  function update(patch: Partial<PitchDetailsForm>) {
    setForm((prev) => ({ ...prev, ...patch }));
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    message.clear();
    const result = buildPitchDetailsUpdate(form);
    if (!result.ok) {
      message.fail(result.error);
      return;
    }
    updateMutation.mutate(result.input);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-lg font-bold tracking-wider text-foreground uppercase">Pitch Information &amp; Location</h2>
        <p className="mt-1 text-xs text-muted-foreground">Update the public description, surface, coordinates, and details of this Pitch.</p>
      </div>

      <FormBanner kind="success" message={message.success} />
      <FormBanner kind="error" message={message.error} />

      <form onSubmit={onSubmit} className="space-y-5">
        <div className={SECTION_CLASS}>
          <div className="flex items-center justify-between gap-4 border-b border-border pb-4">
            <div>
              <label htmlFor="pitch-edit-active" className="block font-heading text-sm font-bold tracking-wide text-foreground uppercase">
                Pitch Status
              </label>
              <p id="pitch-edit-active-help" className="mt-0.5 text-xs text-muted-foreground">
                When inactive, this Pitch is closed and hidden from all Players regardless of Game Options.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Switch
                id="pitch-edit-active"
                checked={form.isActive}
                onCheckedChange={(isActive) => update({ isActive })}
                aria-describedby="pitch-edit-active-help"
              />
              <span className="w-16 font-mono text-xs font-bold text-foreground" aria-hidden="true">
                {form.isActive ? "ACTIVE" : "INACTIVE"}
              </span>
            </div>
          </div>

          <PitchInfoFields value={form} onChange={update} idPrefix="pitch-edit" />
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="lg" className="min-h-11" disabled={updateMutation.isPending}>
            {updateMutation.isPending ? "Saving Changes..." : "Save Pitch Details"}
          </Button>
        </div>
      </form>
    </div>
  );
}
