import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertAction, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/lib/api";
import { formatTimeRange } from "@/lib/formatTime";
import { DAYS_OF_WEEK, addOperatingHoursRule, findRuleConflict, toSetRulesInput, type HoursRule } from "@/lib/operatingHours";
import { invalidateOperatingHoursQueries } from "@/lib/pitchQueries";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";

/** The recurring weekly windows of a Pitch. Edits stay local until saved; saving replaces every rule. */
export function OperatingHoursEditor({ pitchId, canEdit }: { pitchId: string; canEdit: boolean }) {
  const queryClient = useQueryClient();

  const rulesQuery = useQuery({
    queryKey: queryKeys.operatingHours(pitchId),
    queryFn: () => api.getPitchAvailabilityRules(pitchId),
  });

  // null means "no local edits": show what the server holds. Edits survive a failed save.
  const [edited, setEdited] = useState<HoursRule[] | null>(null);
  const rules = useMemo<HoursRule[]>(
    () =>
      edited ??
      (rulesQuery.data ?? []).map(({ id, dayOfWeek, startMinute, endMinute, isActive }) => ({ id, dayOfWeek, startMinute, endMinute, isActive })),
    [edited, rulesQuery.data],
  );

  const [dayOfWeek, setDayOfWeek] = useState(0);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");
  const [isActive, setIsActive] = useState(true);
  const [addProblem, setAddProblem] = useState<string | null>(null);
  const [saveProblem, setSaveProblem] = useState<string | null>(null);
  const [confirmingIndex, setConfirmingIndex] = useState<number | null>(null);

  const saveMutation = useMutation({
    mutationFn: (toSave: HoursRule[]) => api.setPitchAvailabilityRules(pitchId, toSetRulesInput(toSave)),
    onSuccess: async () => {
      setEdited(null);
      toast.success("Operating Hours saved.");
      await invalidateOperatingHoursQueries(queryClient, pitchId);
    },
    onError: (err) => toast.error(err instanceof Error && err.message ? err.message : "The Operating Hours could not be saved. Try again."),
  });

  function edit(next: HoursRule[]) {
    setSaveProblem(null);
    setEdited(next);
  }

  function onAdd(e: FormEvent) {
    e.preventDefault();
    const result = addOperatingHoursRule(rules, { dayOfWeek, startTime, endTime, isActive });
    if (!result.ok) {
      setAddProblem(result.error);
      document.getElementById("hours-start")?.focus();
      return;
    }
    setAddProblem(null);
    edit(result.rules);
  }

  function onSave() {
    const conflict = findRuleConflict(rules);
    if (conflict) {
      setSaveProblem(conflict);
      return;
    }
    setSaveProblem(null);
    saveMutation.mutate(rules);
  }

  if (rulesQuery.isLoading) return <Skeleton className="h-48 rounded-xl" />;

  if (rulesQuery.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>The Operating Hours could not be loaded.</AlertDescription>
        <AlertAction>
          <Button type="button" size="sm" variant="outline" onClick={() => void rulesQuery.refetch()}>
            Retry
          </Button>
        </AlertAction>
      </Alert>
    );
  }

  if (!canEdit) {
    return (
      <Alert>
        <AlertDescription>Only the Pitch Owner can change Operating Hours.</AlertDescription>
      </Alert>
    );
  }

  const sorted = rules
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => a.rule.dayOfWeek - b.rule.dayOfWeek || a.rule.startMinute - b.rule.startMinute);

  return (
    <div className="flex max-w-4xl flex-col gap-8">
      <section aria-labelledby="hours-heading" className="flex flex-col gap-3">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
          <div>
            <h2 id="hours-heading" className="text-base font-semibold text-foreground">
              Weekly Operating Hours
            </h2>
            <p className="text-sm text-muted-foreground">Algiers time, on the half-hour. Players can book only inside these hours.</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-9"
              disabled={saveMutation.isPending || edited === null}
              onClick={() => {
                setEdited(null);
                setConfirmingIndex(null);
                setSaveProblem(null);
              }}
            >
              Reset
            </Button>
            <Button type="button" className="h-9" disabled={saveMutation.isPending || edited === null} onClick={onSave}>
              {saveMutation.isPending ? "Saving" : "Save Operating Hours"}
            </Button>
          </div>
        </div>

        {edited !== null && !saveProblem && <p className="text-sm text-warning">You have changes that are not saved yet.</p>}
        {saveProblem && (
          <Alert variant="destructive">
            <AlertDescription>{saveProblem}</AlertDescription>
          </Alert>
        )}

        {rules.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No Operating Hours yet. Add hours below so Teams can book this Pitch.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map(({ rule, index }) => {
              const label = `${DAYS_OF_WEEK[rule.dayOfWeek]} ${formatTimeRange(rule.startMinute, rule.endMinute)}`;
              const activeId = `hours-rule-active-${index}`;
              return (
                <li
                  key={rule.id ?? `${rule.dayOfWeek}-${rule.startMinute}-${rule.endMinute}-${index}`}
                  className={cn("flex flex-col gap-3 rounded-xl border border-border p-4", !rule.isActive && "opacity-70")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-sm font-medium text-foreground">{DAYS_OF_WEEK[rule.dayOfWeek]}</span>
                      <div className="text-base text-foreground tabular-nums">{formatTimeRange(rule.startMinute, rule.endMinute)}</div>
                    </div>
                    <Badge variant="outline" className={rule.isActive ? "text-success" : "text-muted-foreground"}>
                      {rule.isActive ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                    <Field orientation="horizontal" className="w-auto">
                      <Checkbox
                        id={activeId}
                        checked={rule.isActive}
                        onCheckedChange={() => edit(rules.map((r, i) => (i === index ? { ...r, isActive: !r.isActive } : r)))}
                      />
                      <FieldLabel htmlFor={activeId} className="font-normal">
                        Active
                      </FieldLabel>
                    </Field>

                    {confirmingIndex === index ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm text-destructive">Remove?</span>
                        <Button
                          type="button"
                          variant="destructive"
                          className="h-8"
                          aria-label={`Remove ${label}`}
                          onClick={() => {
                            edit(rules.filter((_, i) => i !== index));
                            setConfirmingIndex(null);
                          }}
                        >
                          Remove
                        </Button>
                        <Button type="button" variant="outline" className="h-8" aria-label={`Keep ${label}`} onClick={() => setConfirmingIndex(null)}>
                          Keep
                        </Button>
                      </div>
                    ) : (
                      <Button type="button" variant="ghost" className="h-8 text-destructive" aria-label={`Remove ${label}`} onClick={() => setConfirmingIndex(index)}>
                        Remove
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <form onSubmit={onAdd} noValidate className="rounded-xl border border-border p-4">
        <FieldSet>
          <FieldLegend>Add hours</FieldLegend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end">
            <Field>
              <FieldLabel htmlFor="hours-day">Day</FieldLabel>
              <NativeSelect id="hours-day" className="w-full" value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))}>
                {DAYS_OF_WEEK.map((day, i) => (
                  <NativeSelectOption key={day} value={i}>
                    {day}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <Field data-invalid={!!addProblem}>
              <FieldLabel htmlFor="hours-start">Opens at</FieldLabel>
              <Input
                id="hours-start"
                type="time"
                step={1800}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                aria-invalid={!!addProblem}
                aria-describedby={addProblem ? "hours-add-error" : undefined}
                className="tabular-nums"
              />
            </Field>
            <Field data-invalid={!!addProblem}>
              <FieldLabel htmlFor="hours-end">Closes at</FieldLabel>
              <Input
                id="hours-end"
                type="time"
                step={1800}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                aria-invalid={!!addProblem}
                aria-describedby={addProblem ? "hours-add-error" : undefined}
                className="tabular-nums"
              />
            </Field>
            <Field orientation="horizontal" className="h-9">
              <Checkbox id="hours-active" checked={isActive} onCheckedChange={(checked) => setIsActive(checked)} />
              <FieldLabel htmlFor="hours-active" className="font-normal">
                Active
              </FieldLabel>
            </Field>
          </div>
          {addProblem && <FieldError id="hours-add-error">{addProblem}</FieldError>}
        </FieldSet>
        <div className="mt-4 flex justify-end">
          <Button type="submit" variant="outline" className="h-9">
            <Plus aria-hidden />
            Add hours
          </Button>
        </div>
      </form>
    </div>
  );
}
