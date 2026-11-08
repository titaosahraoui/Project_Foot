"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GameOption, MatchFormat, PitchDetail } from "@footconnect/shared";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/format-money";

interface PitchGameOptionsEditorProps {
  pitch: PitchDetail;
}

export function PitchGameOptionsEditor({ pitch }: PitchGameOptionsEditorProps) {
  const queryClient = useQueryClient();

  // Load all Game Options for this pitch (both active and inactive)
  const {
    data: gameOptions,
    isLoading,
    error: loadError,
    refetch,
  } = useQuery<GameOption[]>({
    queryKey: ["pitch-game-options", pitch.id],
    queryFn: () => api.getPitchGameOptions(pitch.id),
  });

  // New Game Option Form State
  const [newFormat, setNewFormat] = useState<MatchFormat>("SEVEN_A_SIDE");
  const [newDuration, setNewDuration] = useState<number>(60);
  const [newPriceDzd, setNewPriceDzd] = useState<string>("4000");

  // Edit Price State
  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [editPriceDzd, setEditPriceDzd] = useState<string>("");

  // Deactivate Last Option Warning State
  const [pendingDeactivateOption, setPendingDeactivateOption] = useState<GameOption | null>(null);

  // Status feedback
  const [formError, setFormError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activeOptions = (gameOptions ?? []).filter((o) => o.isActive);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["pitch-game-options", pitch.id] });
    void queryClient.invalidateQueries({ queryKey: ["pitch", pitch.id] });
    void queryClient.invalidateQueries({ queryKey: ["my-pitches"] });
  };

  // Create Mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      const parsedMajor = parseFloat(newPriceDzd);
      if (isNaN(parsedMajor) || parsedMajor <= 0) {
        throw new Error("Please enter a valid price in DZD greater than zero.");
      }
      return api.createPitchGameOption(pitch.id, {
        format: newFormat,
        durationMinutes: newDuration,
        price: {
          amountMinor: Math.round(parsedMajor * 100),
          currency: "DZD",
        },
      });
    },
    onSuccess: () => {
      invalidateAll();
      setFormError(null);
      setSuccessMessage("Game Option created successfully.");
      setNewPriceDzd("4000");
      setTimeout(() => setSuccessMessage(null), 4000);
    },
    onError: (err: Error) => {
      setFormError(err.message || "Failed to create Game Option.");
    },
  });

  // Update (Price or isActive) Mutation
  const updateMutation = useMutation({
    mutationFn: async ({
      optionId,
      priceMinor,
      isActive,
    }: {
      optionId: string;
      priceMinor?: number;
      isActive?: boolean;
    }) => {
      return api.updatePitchGameOption(pitch.id, optionId, {
        price: priceMinor !== undefined ? { amountMinor: priceMinor, currency: "DZD" } : undefined,
        isActive,
      });
    },
    onSuccess: () => {
      invalidateAll();
      setEditingOptionId(null);
      setPendingDeactivateOption(null);
      setFormError(null);
      setSuccessMessage("Game Option updated successfully.");
      setTimeout(() => setSuccessMessage(null), 4000);
    },
    onError: (err: Error) => {
      setFormError(err.message || "Failed to update Game Option.");
    },
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    createMutation.mutate();
  };

  const handleStartEditPrice = (opt: GameOption) => {
    setEditingOptionId(opt.id);
    setEditPriceDzd((opt.price.amountMinor / 100).toString());
    setFormError(null);
  };

  const handleSavePrice = (optionId: string) => {
    const parsedMajor = parseFloat(editPriceDzd);
    if (isNaN(parsedMajor) || parsedMajor <= 0) {
      setFormError("Please enter a valid price in DZD.");
      return;
    }
    updateMutation.mutate({
      optionId,
      priceMinor: Math.round(parsedMajor * 100),
    });
  };

  const handleToggleActive = (opt: GameOption) => {
    setFormError(null);
    if (opt.isActive) {
      // Deactivating: check if it's the last active option
      if (activeOptions.length === 1) {
        setPendingDeactivateOption(opt);
        return;
      }
      updateMutation.mutate({ optionId: opt.id, isActive: false });
    } else {
      // Reactivating
      updateMutation.mutate({ optionId: opt.id, isActive: true });
    }
  };

  const handleConfirmDeactivateLast = () => {
    if (!pendingDeactivateOption) return;
    updateMutation.mutate({
      optionId: pendingDeactivateOption.id,
      isActive: false,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header and Guidance */}
      <div>
        <h2 className="text-lg font-headline font-bold uppercase tracking-wider text-white">
          Game Options Editor
        </h2>
        <p className="text-xs text-on-surface-variant mt-1">
          Define the fixed-price match offerings (Format, Duration and Price) available for teams on this Pitch.
        </p>
      </div>

      {/* Immutable Guidance Banner */}
      <div className="rounded-xl border border-white/10 bg-on-brand/40 p-4 text-xs text-on-surface-variant flex items-start gap-3">
        <span className="text-base" aria-hidden="true">💡</span>
        <div>
          <strong className="text-white block font-headline uppercase tracking-wider mb-0.5">
            Format & Duration Guidance
          </strong>
          Format and Duration cannot be modified after creation because confirmed Bookings and match records snapshot them.
          To offer a different Format or Duration, deactivate the existing option and add a new Game Option below.
        </div>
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

      {formError && (
        <div
          role="alert"
          aria-live="polite"
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-xs font-semibold text-red-400"
        >
          {formError}
        </div>
      )}

      {/* Warning Dialog for Deactivating Last Active Option */}
      {pendingDeactivateOption && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="last-active-dialog-title"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-5 space-y-3"
        >
          <div className="flex items-center gap-2 text-amber-400 font-headline font-bold uppercase text-sm">
            <span aria-hidden="true">⚠️</span>
            <span id="last-active-dialog-title">Warning: Deactivating Last Active Option</span>
          </div>
          <p className="text-xs text-white leading-relaxed">
            Deactivating <strong className="text-brand">{pendingDeactivateOption.format.replace(/_/g, " ")} ({pendingDeactivateOption.durationMinutes} min)</strong> will
            leave this Pitch with no active Game Options. Players will <strong>not be able to see or book this pitch</strong> in matchmaking or search until an active Game Option is added or restored.
          </p>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleConfirmDeactivateLast}
              disabled={updateMutation.isPending}
              className="min-h-[44px] rounded-lg bg-amber-500 px-4 py-2 text-xs font-headline font-bold uppercase tracking-wider text-black hover:bg-amber-400 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {updateMutation.isPending ? "Deactivating..." : "Deactivate Anyway"}
            </button>
            <button
              type="button"
              onClick={() => setPendingDeactivateOption(null)}
              className="min-h-[44px] rounded-lg bg-white/10 px-4 py-2 text-xs font-headline font-semibold uppercase tracking-wider text-white hover:bg-white/20 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Game Options List */}
      <div className="space-y-3">
        <h3 className="text-sm font-headline font-bold uppercase tracking-wider text-white">
          Configured Options ({gameOptions?.length ?? 0})
        </h3>

        {isLoading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <div key={i} className="h-16 rounded-xl bg-white/5 animate-pulse border border-white/10" />
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-xs text-red-400">
            Failed to load Game Options.{" "}
            <button type="button" onClick={() => void refetch()} className="underline font-bold">
              Retry
            </button>
          </div>
        ) : !gameOptions || gameOptions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-surface p-6 text-center text-xs text-on-surface-variant">
            No Game Options created yet. Add at least one option below to make this Pitch visible to players.
          </div>
        ) : (
          <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-surface overflow-hidden">
            {gameOptions.map((opt) => {
              const isEditingThisPrice = editingOptionId === opt.id;

              return (
                <div
                  key={opt.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider ${
                        opt.isActive
                          ? "bg-success/15 text-success border border-success/30"
                          : "bg-white/5 text-outline border border-white/10"
                      }`}
                    >
                      {opt.isActive ? "ACTIVE" : "INACTIVE"}
                    </span>
                    <div>
                      <span className="font-headline font-bold uppercase text-white tracking-wide text-sm block">
                        {opt.format.replace(/_/g, " ")} · {opt.durationMinutes} min
                      </span>
                      <span className="text-xs text-on-surface-variant font-mono">
                        Fixed Match Offer
                      </span>
                    </div>
                  </div>

                  {/* Price & Actions */}
                  <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                    {isEditingThisPrice ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="100"
                          value={editPriceDzd}
                          onChange={(e) => setEditPriceDzd(e.target.value)}
                          className="min-h-[44px] w-28 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                          placeholder="Price DZD"
                        />
                        <button
                          type="button"
                          onClick={() => handleSavePrice(opt.id)}
                          disabled={updateMutation.isPending}
                          className="min-h-[44px] rounded-lg bg-brand px-3 py-1.5 text-xs font-headline font-bold uppercase tracking-wider text-on-brand hover:bg-brand-press transition-colors"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingOptionId(null)}
                          className="min-h-[44px] rounded-lg bg-white/10 px-3 py-1.5 text-xs font-headline font-semibold uppercase tracking-wider text-white hover:bg-white/20 transition-colors"
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-mono font-bold text-success">
                          {formatMoney(opt.price)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStartEditPrice(opt)}
                          className="min-h-[44px] rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-headline font-semibold uppercase tracking-wider text-on-surface-variant hover:text-white hover:bg-white/10 transition-colors"
                        >
                          Edit Price
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleActive(opt)}
                      disabled={updateMutation.isPending}
                      className={`min-h-[44px] rounded-lg px-3 py-1.5 text-xs font-headline font-bold uppercase tracking-wider transition-colors ${
                        opt.isActive
                          ? "bg-red-500/10 text-red-400 border border-red-500/20 hover:bg-red-500/20"
                          : "bg-brand/10 text-brand border border-brand/20 hover:bg-brand/20"
                      }`}
                    >
                      {opt.isActive ? "Deactivate" : "Reactivate"}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add New Game Option Form */}
      <div className="rounded-xl border border-white/10 bg-surface p-5 space-y-4">
        <h3 className="text-sm font-headline font-bold uppercase tracking-wider text-white">
          + Add New Game Option
        </h3>

        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="new-opt-format" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                Format *
              </label>
              <select
                id="new-opt-format"
                value={newFormat}
                onChange={(e) => setNewFormat(e.target.value as MatchFormat)}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-3 py-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                <option value="FIVE_A_SIDE">5-a-side (5v5)</option>
                <option value="SEVEN_A_SIDE">7-a-side (7v7)</option>
                <option value="ELEVEN_A_SIDE">11-a-side (11v11)</option>
              </select>
            </div>

            <div>
              <label htmlFor="new-opt-duration" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                Duration *
              </label>
              <select
                id="new-opt-duration"
                value={newDuration}
                onChange={(e) => setNewDuration(Number(e.target.value))}
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-on-brand/60 px-3 py-2 text-xs text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {[30, 60, 90, 120, 150, 180].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="new-opt-price" className="block text-xs font-mono uppercase tracking-wider text-on-surface-variant mb-1">
                Price (DZD) *
              </label>
              <input
                id="new-opt-price"
                type="number"
                min="0"
                step="100"
                required
                value={newPriceDzd}
                onChange={(e) => setNewPriceDzd(e.target.value)}
                placeholder="4000"
                className="min-h-[44px] w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-mono text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={createMutation.isPending}
              className="min-h-[44px] rounded-lg bg-brand px-5 py-2.5 text-xs font-headline font-bold uppercase tracking-wider text-on-brand hover:bg-brand-press transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {createMutation.isPending ? "Adding Option..." : "Add Game Option"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
