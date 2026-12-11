import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { GameOption, MatchFormat, PitchDetail, UpdateGameOptionInput } from "@footconnect/shared";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatMoney } from "@/lib/formatMoney";
import { gameOptionLabel } from "@/lib/formatPitch";
import { problemFor, type FieldProblem } from "@/lib/formProblems";
import { checkGameOptionDraft, DURATION_OPTIONS, durationLabel, FORMAT_OPTIONS } from "@/lib/pitchForm";
import { invalidateGameOptionQueries } from "@/lib/pitchQueries";
import { queryKeys } from "@/lib/queryKeys";

function errorText(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

/**
 * The Game Options tab: the fixed-price offers (Format, length, price) a Pitch sells. Only the price
 * can change after creation, because Bookings and match records keep the Format and length they were made with.
 */
export function PitchGameOptionsEditor({ pitch }: { pitch: PitchDetail }) {
  const queryClient = useQueryClient();

  const optionsQuery = useQuery({
    queryKey: queryKeys.pitchGameOptions(pitch.id),
    queryFn: () => api.getPitchGameOptions(pitch.id),
  });
  const options = optionsQuery.data ?? [];
  const active = options.filter((option) => option.isActive);

  const [format, setFormat] = useState<MatchFormat>("FIVE_A_SIDE");
  const [durationMinutes, setDurationMinutes] = useState<number>(60);
  const [priceDzd, setPriceDzd] = useState("");
  const [attempted, setAttempted] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriceDzd, setEditPriceDzd] = useState("");
  const [editProblem, setEditProblem] = useState<string | null>(null);
  const [pendingDeactivation, setPendingDeactivation] = useState<GameOption | null>(null);

  const addCheck = checkGameOptionDraft({ format, durationMinutes, priceDzd }, active);
  const problems: readonly FieldProblem[] = attempted && !addCheck.ok ? addCheck.problems : [];
  const formatProblem = problemFor(problems, "game-option-format");
  const priceProblem = problemFor(problems, "game-option-price");

  const createMutation = useMutation({
    mutationFn: () => {
      if (!addCheck.ok) throw new Error("The Game Option is not valid.");
      return api.createPitchGameOption(pitch.id, addCheck.input);
    },
    onSuccess: async (option) => {
      toast.success(`${gameOptionLabel(option.format, option.durationMinutes)} added.`);
      setPriceDzd("");
      setAttempted(false);
      await invalidateGameOptionQueries(queryClient, pitch.id);
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ optionId, input }: { optionId: string; input: UpdateGameOptionInput }) =>
      api.updatePitchGameOption(pitch.id, optionId, input),
    onSuccess: async (option, { input }) => {
      const label = gameOptionLabel(option.format, option.durationMinutes);
      toast.success(input.price ? `${label} now costs ${formatMoney(option.price)}.` : input.isActive ? `${label} is active again.` : `${label} is deactivated.`);
      setEditingId(null);
      setPendingDeactivation(null);
      await invalidateGameOptionQueries(queryClient, pitch.id);
    },
    onError: (err) => {
      setPendingDeactivation(null);
      toast.error(errorText(err, "The Game Option could not be changed. Try again."));
    },
  });

  function onCreate(e: FormEvent) {
    e.preventDefault();
    setAttempted(true);
    createMutation.reset();
    if (!addCheck.ok) {
      document.getElementById(addCheck.problems[0]?.field ?? "")?.focus();
      return;
    }
    createMutation.mutate();
  }

  function startEditing(option: GameOption) {
    setEditingId(option.id);
    setEditProblem(null);
    setEditPriceDzd(String(option.price.amountMinor / 100));
  }

  function savePrice(option: GameOption) {
    const check = checkGameOptionDraft({ format: option.format, durationMinutes: option.durationMinutes, priceDzd: editPriceDzd }, active, option.id);
    if (!check.ok) {
      setEditProblem(problemFor(check.problems, "game-option-price") ?? check.problems[0]?.message ?? null);
      document.getElementById(`game-option-edit-price-${option.id}`)?.focus();
      return;
    }
    setEditProblem(null);
    updateMutation.mutate({ optionId: option.id, input: { price: check.input.price } });
  }

  const isLastActive = pendingDeactivation !== null && pendingDeactivation.isActive && active.length === 1;

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section aria-labelledby="game-options-heading" className="flex flex-col gap-3">
        <div>
          <h2 id="game-options-heading" className="text-base font-semibold text-foreground">
            Game Options
          </h2>
          <p className="text-sm text-muted-foreground">
            The Format, length and price Teams can book. Only the price can change: to offer another Format or length, add a Game Option and
            deactivate the old one.
          </p>
        </div>

        {optionsQuery.isLoading ? (
          <Skeleton className="h-32 rounded-xl" />
        ) : optionsQuery.isError ? (
          <Alert variant="destructive">
            <AlertDescription>The Game Options could not be loaded.</AlertDescription>
            <AlertAction>
              <Button type="button" size="sm" variant="outline" onClick={() => void optionsQuery.refetch()}>
                Retry
              </Button>
            </AlertAction>
          </Alert>
        ) : options.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No Game Options yet. Add one below so Players can see and book this Pitch.
          </p>
        ) : (
          <ul className="divide-y divide-border rounded-xl border border-border">
            {options.map((option) => {
              const label = gameOptionLabel(option.format, option.durationMinutes);
              const editing = editingId === option.id;
              return (
                <li key={option.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-medium text-foreground">{label}</span>
                    <Badge variant={option.isActive ? "secondary" : "outline"} className={option.isActive ? "text-success" : "text-muted-foreground"}>
                      {option.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  <div className="flex flex-wrap items-start gap-2">
                    {editing ? (
                      <Field data-invalid={!!editProblem} className="w-auto">
                        <FieldLabel htmlFor={`game-option-edit-price-${option.id}`} className="sr-only">
                          Price for {label}
                        </FieldLabel>
                        <div className="flex items-center gap-2">
                          <InputGroup className="w-36">
                            <InputGroupInput
                              id={`game-option-edit-price-${option.id}`}
                              inputMode="numeric"
                              autoComplete="off"
                              autoFocus
                              value={editPriceDzd}
                              onChange={(e) => setEditPriceDzd(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  savePrice(option);
                                }
                                if (e.key === "Escape") setEditingId(null);
                              }}
                              aria-invalid={!!editProblem}
                              aria-describedby={editProblem ? `game-option-edit-price-${option.id}-error` : undefined}
                              className="tabular-nums"
                            />
                            <InputGroupAddon align="inline-end">
                              <InputGroupText>DZD</InputGroupText>
                            </InputGroupAddon>
                          </InputGroup>
                          <Button type="button" className="h-9" disabled={updateMutation.isPending} onClick={() => savePrice(option)}>
                            Save price
                          </Button>
                          <Button type="button" variant="ghost" className="h-9" onClick={() => setEditingId(null)}>
                            Cancel
                          </Button>
                        </div>
                        {editProblem && <FieldError id={`game-option-edit-price-${option.id}-error`}>{editProblem}</FieldError>}
                      </Field>
                    ) : (
                      <>
                        <span className="self-center text-sm font-medium text-foreground tabular-nums">{formatMoney(option.price)}</span>
                        <Button type="button" variant="outline" className="h-9" aria-label={`Edit the price of ${label}`} onClick={() => startEditing(option)}>
                          Edit price
                        </Button>
                      </>
                    )}

                    {option.isActive ? (
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-9 text-destructive"
                        aria-label={`Deactivate ${label}`}
                        disabled={updateMutation.isPending}
                        onClick={() => setPendingDeactivation(option)}
                      >
                        Deactivate
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="outline"
                        className="h-9"
                        aria-label={`Reactivate ${label}`}
                        disabled={updateMutation.isPending}
                        onClick={() => updateMutation.mutate({ optionId: option.id, input: { isActive: true } })}
                      >
                        Reactivate
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <form onSubmit={onCreate} noValidate className="flex flex-col gap-4 rounded-xl border border-border p-4">
        <FieldSet>
          <FieldLegend>Add a Game Option</FieldLegend>
          <FieldDescription>One active Game Option per Format and length. Prices are in whole dinars, paid at the venue.</FieldDescription>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field data-invalid={!!formatProblem}>
              <FieldLabel htmlFor="game-option-format">Format</FieldLabel>
              <NativeSelect
                id="game-option-format"
                className="w-full"
                value={format}
                onChange={(e) => setFormat(e.target.value as MatchFormat)}
                aria-invalid={!!formatProblem}
                aria-describedby={formatProblem ? "game-option-format-error" : undefined}
              >
                {FORMAT_OPTIONS.map((option) => (
                  <NativeSelectOption key={option.value} value={option.value}>
                    {option.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field>
              <FieldLabel htmlFor="game-option-duration">Length</FieldLabel>
              <NativeSelect id="game-option-duration" className="w-full" value={durationMinutes} onChange={(e) => setDurationMinutes(Number(e.target.value))}>
                {DURATION_OPTIONS.map((minutes) => (
                  <NativeSelectOption key={minutes} value={minutes}>
                    {durationLabel(minutes)}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field data-invalid={!!priceProblem}>
              <FieldLabel htmlFor="game-option-price">Price</FieldLabel>
              <InputGroup>
                <InputGroupInput
                  id="game-option-price"
                  inputMode="numeric"
                  autoComplete="off"
                  value={priceDzd}
                  onChange={(e) => setPriceDzd(e.target.value)}
                  aria-invalid={!!priceProblem}
                  aria-describedby={priceProblem ? "game-option-price-error" : undefined}
                  className="tabular-nums"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupText>DZD</InputGroupText>
                </InputGroupAddon>
              </InputGroup>
            </Field>
          </div>
          {formatProblem && <FieldError id="game-option-format-error">{formatProblem}</FieldError>}
          {priceProblem && <FieldError id="game-option-price-error">{priceProblem}</FieldError>}
        </FieldSet>

        {createMutation.isError && (
          <Alert variant="destructive">
            <AlertDescription>{errorText(createMutation.error, "The Game Option could not be added. Try again.")}</AlertDescription>
          </Alert>
        )}

        <div className="flex justify-end">
          <Button type="submit" className="h-10" disabled={createMutation.isPending}>
            <Plus aria-hidden />
            {createMutation.isPending ? "Adding" : "Add Game Option"}
          </Button>
        </div>
      </form>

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
            <Button type="button" variant="outline" className="h-9" onClick={() => setPendingDeactivation(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              className="h-9"
              disabled={updateMutation.isPending}
              onClick={() => pendingDeactivation && updateMutation.mutate({ optionId: pendingDeactivation.id, input: { isActive: false } })}
            >
              {updateMutation.isPending ? "Deactivating" : isLastActive ? "Deactivate anyway" : "Deactivate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
