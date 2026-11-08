"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PitchDetail } from "@footconnect/shared";
import { api } from "@/lib/api";
import { BUFFER_OPTIONS, LEAD_TIME_OPTIONS } from "./pitch-constants";

interface PitchBookingSettingsEditorProps {
  pitch: PitchDetail;
  onUpdated?: () => void;
}

export function PitchBookingSettingsEditor({
  pitch,
  onUpdated,
}: PitchBookingSettingsEditorProps) {
  const queryClient = useQueryClient();

  const [bufferMinutes, setBufferMinutes] = useState<number>(pitch.bufferMinutes ?? 0);
  const [leadTimeMinutes, setLeadTimeMinutes] = useState<number>(pitch.leadTimeMinutes ?? 120);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: async () => {
      return api.updatePitch(pitch.id, {
        bufferMinutes,
        leadTimeMinutes,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["pitch", pitch.id] });
      void queryClient.invalidateQueries({ queryKey: ["available-slots", pitch.id] });
      void queryClient.invalidateQueries({ queryKey: ["my-pitches"] });
      setErrorMessage(null);
      setSuccessMessage("Booking settings saved successfully.");
      setTimeout(() => setSuccessMessage(null), 4000);
      onUpdated?.();
    },
    onError: (err: Error) => {
      setErrorMessage(err.message || "Failed to update booking settings.");
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    saveMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white">
          Booking Settings (Buffer & Lead Time)
        </h2>
        <p className="text-xs text-on-surface-variant mt-1">
          Configure operational turnaround rules between bookings and minimum advance notice requirements.
        </p>
      </div>

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-success/30 bg-success/10 p-4 text-xs font-semibold text-success"
        >
          ✓ {successMessage}
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs font-semibold text-red-400"
        >
          {errorMessage}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-xl border border-white/10 bg-surface p-5 space-y-6">
          {/* Buffer Setting */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pitch-buffer-select"
                className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant"
              >
                Changeover Buffer (Minutes)
              </label>
              <span className="text-[11px] font-mono text-outline">
                Default: 0 min
              </span>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              The changeover time reserved immediately after each confirmed or pending Booking before
              the Pitch can be booked again. Prevents back-to-back overlap and allows teams to leave
              and arrive smoothly.
            </p>

            <select
              id="pitch-buffer-select"
              value={bufferMinutes}
              onChange={(e) => setBufferMinutes(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {BUFFER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="border-t border-white/10" />

          {/* Lead Time Setting */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pitch-lead-time-select"
                className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant"
              >
                Booking Lead Time (Minutes)
              </label>
              <span className="text-[11px] font-mono text-outline">
                Default: 120 min (2h)
              </span>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              The minimum notice between when a player requests a booking and the start of the Slot.
              Gives you sufficient time to review and confirm requests before kick-off.
            </p>

            <select
              id="pitch-lead-time-select"
              value={leadTimeMinutes}
              onChange={(e) => setLeadTimeMinutes(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {LEAD_TIME_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saveMutation.isPending}
            className="min-h-[44px] rounded-lg bg-brand px-6 py-2.5 text-xs font-headline font-bold uppercase tracking-wider text-on-brand shadow hover:bg-brand-press transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {saveMutation.isPending ? "Saving Settings..." : "Save Booking Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
