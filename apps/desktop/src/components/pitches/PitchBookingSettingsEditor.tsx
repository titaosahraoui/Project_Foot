import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { BufferMinutes, LeadTimeMinutes, PitchDetail } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { invalidatePitchQueries } from "@/lib/pitchQueries";
import { BookingRuleFields } from "./BookingRuleFields";
import { FormBanner } from "./FormBanner";
import { SECTION_CLASS } from "./pitchFieldStyles";
import { useSaveMessage } from "./useSaveMessage";

/** The Booking Settings tab: the changeover Buffer and the Lead Time a Booking request needs. */
export function PitchBookingSettingsEditor({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();
  const [bufferMinutes, setBufferMinutes] = useState<BufferMinutes>(pitch.bufferMinutes);
  const [leadTimeMinutes, setLeadTimeMinutes] = useState<LeadTimeMinutes>(pitch.leadTimeMinutes);
  const message = useSaveMessage();

  const saveMutation = useMutation({
    mutationFn: () => api.updatePitch(pitch.id, { bufferMinutes, leadTimeMinutes }),
    onSuccess: async () => {
      message.succeed("Booking settings saved successfully.");
      await invalidatePitchQueries(queryClient, pitch.id);
    },
    onError: (err) => message.fail(err instanceof Error && err.message ? err.message : "Failed to update booking settings."),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    message.clear();
    saveMutation.mutate();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-lg font-bold tracking-wider text-foreground uppercase">Booking Settings (Buffer &amp; Lead Time)</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Configure the turnaround between Bookings and the minimum notice a Booking request needs.
        </p>
      </div>

      <FormBanner kind="success" message={message.success} />
      <FormBanner kind="error" message={message.error} />

      <form onSubmit={onSubmit} className="space-y-6">
        <div className={SECTION_CLASS}>
          <BookingRuleFields
            idPrefix="pitch-settings"
            bufferMinutes={bufferMinutes}
            leadTimeMinutes={leadTimeMinutes}
            onBufferChange={setBufferMinutes}
            onLeadTimeChange={setLeadTimeMinutes}
          />
        </div>

        <div className="flex justify-end">
          <Button type="submit" size="lg" className="min-h-11" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? "Saving Settings..." : "Save Booking Settings"}
          </Button>
        </div>
      </form>
    </div>
  );
}
