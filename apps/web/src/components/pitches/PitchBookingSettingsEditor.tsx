"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { PitchDetail } from "@footconnect/shared";
import { api } from "@/lib/api";

const BUFFER_OPTIONS = [
  { value: 0, label: "0 minutes (No changeover buffer — Default)" },
  { value: 5, label: "5 minutes" },
  { value: 10, label: "10 minutes" },
  { value: 15, label: "15 minutes" },
  { value: 20, label: "20 minutes" },
  { value: 25, label: "25 minutes" },
  { value: 30, label: "30 minutes" },
  { value: 45, label: "45 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
];

const LEAD_TIME_OPTIONS = [
  { value: 0, label: "0 minutes (Instant booking permitted)" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "60 minutes (1 hour)" },
  { value: 120, label: "120 minutes (2 hours — Default)" },
  { value: 180, label: "180 minutes (3 hours)" },
  { value: 240, label: "240 minutes (4 hours)" },
  { value: 360, label: "360 minutes (6 hours)" },
  { value: 720, label: "720 minutes (12 hours)" },
  { value: 1440, label: "1,440 minutes (24 hours / 1 day)" },
  { value: 2880, label: "2,880 minutes (48 hours / 2 days)" },
];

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
        <p className="text-xs text-[#c4c9ac] mt-1">
          Configure operational turnaround rules between bookings and minimum advance notice requirements.
        </p>
      </div>

      {successMessage && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[#00fd93]/30 bg-[#00fd93]/10 p-4 text-xs font-semibold text-[#00fd93]"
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
        <div className="rounded-xl border border-white/10 bg-[#111412] p-5 space-y-6">
          {/* Buffer Setting */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="pitch-buffer-select"
                className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac]"
              >
                Changeover Buffer (Minutes)
              </label>
              <span className="text-[11px] font-mono text-[#8e9379]">
                Default: 0 min
              </span>
            </div>

            <p className="text-xs text-[#c4c9ac] leading-relaxed">
              The changeover time reserved immediately after each confirmed or pending Booking before
              the Pitch can be booked again. Prevents back-to-back overlap and allows teams to leave
              and arrive smoothly.
            </p>

            <select
              id="pitch-buffer-select"
              value={bufferMinutes}
              onChange={(e) => setBufferMinutes(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#161e00]/60 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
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
                className="block text-xs font-mono uppercase tracking-wider text-[#c4c9ac]"
              >
                Booking Lead Time (Minutes)
              </label>
              <span className="text-[11px] font-mono text-[#8e9379]">
                Default: 120 min (2h)
              </span>
            </div>

            <p className="text-xs text-[#c4c9ac] leading-relaxed">
              The minimum notice between when a player requests a booking and the start of the Slot.
              Gives you sufficient time to review and confirm requests before kick-off.
            </p>

            <select
              id="pitch-lead-time-select"
              value={leadTimeMinutes}
              onChange={(e) => setLeadTimeMinutes(Number(e.target.value))}
              className="min-h-[44px] w-full rounded-lg border border-white/10 bg-[#161e00]/60 px-4 py-2.5 text-sm text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c3f400]"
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
            className="min-h-[44px] rounded-lg bg-[#c3f400] px-6 py-2.5 text-xs font-headline font-bold uppercase tracking-wider text-[#161e00] shadow hover:bg-[#abd600] transition-all disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {saveMutation.isPending ? "Saving Settings..." : "Save Booking Settings"}
          </button>
        </div>
      </form>
    </div>
  );
}
