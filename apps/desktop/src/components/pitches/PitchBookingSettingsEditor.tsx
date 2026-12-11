import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { BufferMinutes, LeadTimeMinutes, PitchDetail } from "@footconnect/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { invalidatePitchQueries } from "@/lib/pitchQueries";
import { BookingRuleFields } from "./BookingRuleFields";

/** The Booking settings tab: the Buffer kept after each Booking and the Lead Time a request needs. */
export function PitchBookingSettingsEditor({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();
  const [bufferMinutes, setBufferMinutes] = useState<BufferMinutes>(pitch.bufferMinutes);
  const [leadTimeMinutes, setLeadTimeMinutes] = useState<LeadTimeMinutes>(pitch.leadTimeMinutes);

  const saveMutation = useMutation({
    mutationFn: () => api.updatePitch(pitch.id, { bufferMinutes, leadTimeMinutes }),
    onSuccess: async () => {
      toast.success("Booking rules saved.");
      await invalidatePitchQueries(queryClient, pitch.id);
    },
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    saveMutation.mutate();
  }

  return (
    <form onSubmit={onSubmit} className="flex max-w-3xl flex-col gap-6">
      <BookingRuleFields
        idPrefix="pitch-settings"
        bufferMinutes={bufferMinutes}
        leadTimeMinutes={leadTimeMinutes}
        onBufferChange={setBufferMinutes}
        onLeadTimeChange={setLeadTimeMinutes}
      />

      {saveMutation.isError && (
        <Alert variant="destructive">
          <AlertDescription>
            {saveMutation.error instanceof Error && saveMutation.error.message ? saveMutation.error.message : "The booking rules could not be saved. Try again."}
          </AlertDescription>
        </Alert>
      )}

      <div className="flex justify-end">
        <Button type="submit" className="h-10" disabled={saveMutation.isPending}>
          {saveMutation.isPending ? "Saving" : "Save booking rules"}
        </Button>
      </div>
    </form>
  );
}
