import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { GameOption, MatchFormat, PitchDetail, UpdateGameOptionInput } from "@footconnect/shared";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/formatMoney";
import { gameOptionLabel } from "@/lib/formatPitch";
import { DURATION_OPTIONS, FORMAT_OPTIONS } from "@/lib/pitchForm";
import { invalidateGameOptionQueries } from "@/lib/pitchQueries";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { FormBanner } from "./FormBanner";
import { FIELD_LABEL_CLASS, SECTION_CLASS, SECTION_TITLE_CLASS, SELECT_CLASS } from "./pitchFieldStyles";
import { useSaveMessage } from "./useSaveMessage";

/** A typed DZD price as minor units, or null when it is empty, not a number or not above zero. */
function dzdToMinor(text: string): number | null {
  const value = text.trim() === "" ? NaN : Number(text);
  return Number.isFinite(value) && value > 0 ? Math.round(value * 100) : null;
}

/**
 * The Game Options tab: the fixed-price offers (Format, Duration, price) a Pitch sells. Only the price
 * can change after creation, because Bookings and match records snapshot Format and Duration.
 */
export function PitchGameOptionsEditor({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();
  const message = useSaveMessage();

  const optionsQuery = useQuery({
    queryKey: queryKeys.pitchGameOptions(pitch.id),
    queryFn: () => api.getPitchGameOptions(pitch.id),
  });
  const options = optionsQuery.data ?? [];
  const activeCount = options.filter((option) => option.isActive).length;

  const [format, setFormat] = useState<MatchFormat>("SEVEN_A_SIDE");
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [priceDzd, setPriceDzd] = useState("4000");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriceDzd, setEditPriceDzd] = useState("");
  const [pendingDeactivation, setPendingDeactivation] = useState<GameOption | null>(null);

  const createMutation = useMutation({
    mutationFn: (amountMinor: number) =>
      api.createPitchGameOption(pitch.id, { format, durationMinutes, price: { amountMinor, currency: "DZD" } }),
    onSuccess: async () => {
      message.succeed("Game Option created successfully.");
      setPriceDzd("4000");
      await invalidateGameOptionQueries(queryClient, pitch.id);
    },
    onError: (err) => message.fail(err instanceof Error && err.message ? err.message : "Failed to create Game Option."),
  });

  const updateMutation = useMutation({
    mutationFn: ({ optionId, input }: { optionId: string; input: UpdateGameOptionInput }) =>
      api.updatePitchGameOption(pitch.id, optionId, input),
    onSuccess: async () => {
      message.succeed("Game Option updated successfully.");
      setEditingId(null);
      setPendingDeactivation(null);
      await invalidateGameOptionQueries(queryClient, pitch.id);
    },
    onError: (err) => {
      setPendingDeactivation(null);
      message.fail(err instanceof Error && err.message ? err.message : "Failed to update Game Option.");
    },
  });

  function onCreate(e: FormEvent) {
    e.preventDefault();
    message.clear();
    const amountMinor = dzdToMinor(priceDzd);
    if (amountMinor === null) {
      message.fail("Please enter a valid price in DZD greater than zero.");
      return;
    }
    createMutation.mutate(amountMinor);
  }

  function startEditing(option: GameOption) {
    message.clear();
    setEditingId(option.id);
    setEditPriceDzd(String(option.price.amountMinor / 100));
  }

  function savePrice(optionId: string) {
    message.clear();
    const amountMinor = dzdToMinor(editPriceDzd);
    if (amountMinor === null) {
      message.fail("Please enter a valid price in DZD greater than zero.");
      return;
    }
    updateMutation.mutate({ optionId, input: { price: { amountMinor, currency: "DZD" } } });
  }

  const isLastActive = pendingDeactivation !== null && pendingDeactivation.isActive && activeCount === 1;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-heading text-lg font-bold tracking-wider text-foreground uppercase">Game Options Editor</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Define the fixed-price match offers (Format, Duration and Price) available to Teams on this Pitch.
        </p>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 p-4 text-xs text-muted-foreground">
        <span className="text-base" aria-hidden="true">
          💡
        </span>
        <div>
          <strong className="mb-0.5 block font-heading tracking-wider text-foreground uppercase">Format &amp; Duration Guidance</strong>
          Format and Duration cannot be modified after creation because confirmed Bookings and match records snapshot them. To offer a
          different Format or Duration, deactivate the existing option and add a new Game Option below.
        </div>
      </div>

      <FormBanner kind="success" message={message.success} />
      <FormBanner kind="error" message={message.error} />

      <div className="space-y-3">
        <h3 className={SECTION_TITLE_CLASS}>Configured Options ({options.length})</h3>

        {optionsQuery.isLoading ? (
          <p className="rounded-xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">Loading Game Options...</p>
        ) : optionsQuery.isError ? (
          <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive">
            Failed to load Game Options.{" "}
            <button type="button" onClick={() => void optionsQuery.refetch()} className="font-bold underline">
              Retry
            </button>
          </div>
        ) : options.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-card p-6 text-center text-xs text-muted-foreground">
            No Game Options created yet. Add at least one option below to make this Pitch visible to Players.
          </p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {options.map((option) => (
              <li key={option.id} className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-3">
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold tracking-wider uppercase",
                      option.isActive ? "border-success/30 bg-success/15 text-success" : "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {option.isActive ? "Active" : "Inactive"}
                  </span>
                  <div>
                    <span className="block font-heading text-sm font-bold tracking-wide text-foreground uppercase">
                      {gameOptionLabel(option.format, option.durationMinutes)}
                    </span>
                    <span className="font-mono text-xs text-muted-foreground">Fixed Match Offer</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
                  {editingId === option.id ? (
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min="0"
                        step="100"
                        aria-label={`Price in DZD for ${gameOptionLabel(option.format, option.durationMinutes)}`}
                        value={editPriceDzd}
                        onChange={(e) => setEditPriceDzd(e.target.value)}
                        className="h-11 w-28 font-mono"
                      />
                      <Button type="button" className="min-h-11" disabled={updateMutation.isPending} onClick={() => savePrice(option.id)}>
                        Save
                      </Button>
                      <Button type="button" variant="outline" className="min-h-11" aria-label="Cancel price edit" onClick={() => setEditingId(null)}>
                        ✕
                      </Button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm font-bold text-success">{formatMoney(option.price)}</span>
                      <Button type="button" variant="outline" className="min-h-11" onClick={() => startEditing(option)}>
                        Edit Price
                      </Button>
                    </div>
                  )}

                  {option.isActive ? (
                    <Button
                      type="button"
                      variant="destructive"
                      className="min-h-11"
                      disabled={updateMutation.isPending}
                      onClick={() => {
                        message.clear();
                        setPendingDeactivation(option);
                      }}
                    >
                      Deactivate
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      className="min-h-11"
                      disabled={updateMutation.isPending}
                      onClick={() => {
                        message.clear();
                        updateMutation.mutate({ optionId: option.id, input: { isActive: true } });
                      }}
                    >
                      Reactivate
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <section className={SECTION_CLASS} aria-labelledby="add-game-option-title">
        <h3 id="add-game-option-title" className={SECTION_TITLE_CLASS}>
          + Add New Game Option
        </h3>
        <form onSubmit={onCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="new-option-format" className={FIELD_LABEL_CLASS}>
                Format *
              </label>
              <select id="new-option-format" value={format} onChange={(e) => setFormat(e.target.value as MatchFormat)} className={SELECT_CLASS}>
                {FORMAT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-option-duration" className={FIELD_LABEL_CLASS}>
                Duration *
              </label>
              <select
                id="new-option-duration"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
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
              <label htmlFor="new-option-price" className={FIELD_LABEL_CLASS}>
                Price (DZD) *
              </label>
              <Input
                id="new-option-price"
                type="number"
                min="0"
                step="100"
                required
                placeholder="4000"
                value={priceDzd}
                onChange={(e) => setPriceDzd(e.target.value)}
                className="h-11 font-mono"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="lg" className="min-h-11" disabled={createMutation.isPending}>
              {createMutation.isPending ? "Adding Option..." : "Add Game Option"}
            </Button>
          </div>
        </form>
      </section>

      <Dialog open={pendingDeactivation !== null} onOpenChange={(open) => !open && setPendingDeactivation(null)}>
        <DialogContent showCloseButton={false}>
          <DialogHeader>
            <DialogTitle>{isLastActive ? "Deactivate the last active Game Option?" : "Deactivate this Game Option?"}</DialogTitle>
            <DialogDescription>
              {pendingDeactivation ? (
                <>
                  <strong className="text-foreground">{gameOptionLabel(pendingDeactivation.format, pendingDeactivation.durationMinutes)}</strong> will
                  no longer be offered to Teams. Existing Bookings keep it.
                  {isLastActive && (
                    <>
                      {" "}
                      This Pitch will have no active Game Options, so Players will <strong className="text-warning">not be able to see or book it</strong>{" "}
                      until one is added or restored.
                    </>
                  )}
                </>
              ) : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => setPendingDeactivation(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="min-h-11"
              disabled={updateMutation.isPending}
              onClick={() => pendingDeactivation && updateMutation.mutate({ optionId: pendingDeactivation.id, input: { isActive: false } })}
            >
              {updateMutation.isPending ? "Deactivating..." : isLastActive ? "Deactivate Anyway" : "Deactivate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
