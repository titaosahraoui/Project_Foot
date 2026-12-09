import { useMemo, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api";
import { formatTimeRange } from "@/lib/formatTime";
import { DAYS_OF_WEEK, addOperatingHoursRule, findRuleConflict, toSetRulesInput, type HoursRule } from "@/lib/operatingHours";
import { invalidateOperatingHoursQueries } from "@/lib/pitchQueries";
import { queryKeys } from "@/lib/queryKeys";
import { cn } from "@/lib/utils";
import { FormBanner } from "./FormBanner";
import { FIELD_LABEL_CLASS, SECTION_CLASS, SECTION_TITLE_CLASS, SELECT_CLASS } from "./pitchFieldStyles";
import { useSaveMessage } from "./useSaveMessage";

/** The recurring weekly windows of a Pitch. Edits stay local until saved; saving replaces every rule. */
export function OperatingHoursEditor({ pitchId, canEdit }: { pitchId: string; canEdit: boolean }) {
  const queryClient = useQueryClient();
  const message = useSaveMessage();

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
  const [confirmingIndex, setConfirmingIndex] = useState<number | null>(null);

  const saveMutation = useMutation({
    mutationFn: (toSave: HoursRule[]) => api.setPitchAvailabilityRules(pitchId, toSetRulesInput(toSave)),
    onSuccess: async () => {
      setEdited(null);
      message.succeed("Operating Hours updated successfully.");
      await invalidateOperatingHoursQueries(queryClient, pitchId);
    },
    onError: (err) => message.fail(err instanceof Error && err.message ? err.message : "Failed to save Operating Hours. Please try again."),
  });

  function edit(next: HoursRule[]) {
    message.clear();
    setEdited(next);
  }

  function onAdd(e: FormEvent) {
    e.preventDefault();
    message.clear();
    const result = addOperatingHoursRule(rules, { dayOfWeek, startTime, endTime, isActive });
    if (!result.ok) {
      message.fail(result.error);
      return;
    }
    setEdited(result.rules);
  }

  function onSave() {
    message.clear();
    const conflict = findRuleConflict(rules);
    if (conflict) {
      message.fail(conflict);
      return;
    }
    saveMutation.mutate(rules);
  }

  if (rulesQuery.isLoading) {
    return <p className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">Loading Operating Hours...</p>;
  }

  if (rulesQuery.isError) {
    return (
      <div role="alert" className="space-y-3 rounded-xl border border-destructive/30 bg-destructive/10 p-8 text-center">
        <h3 className="text-base font-bold text-destructive">Failed to load Operating Hours</h3>
        <p className="text-xs text-muted-foreground">{rulesQuery.error instanceof Error ? rulesQuery.error.message : "A network error occurred."}</p>
        <Button type="button" variant="destructive" className="min-h-11" onClick={() => void rulesQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  if (!canEdit) {
    return (
      <div role="status" className="space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-8 text-center">
        <div className="text-2xl" aria-hidden="true">
          🔒
        </div>
        <h3 className="text-base font-bold text-warning">Access Restricted</h3>
        <p className="mx-auto max-w-md text-xs text-muted-foreground">Only the Pitch Owner can modify Operating Hours.</p>
      </div>
    );
  }

  const sorted = rules
    .map((rule, index) => ({ rule, index }))
    .sort((a, b) => a.rule.dayOfWeek - b.rule.dayOfWeek || a.rule.startMinute - b.rule.startMinute);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 font-heading text-lg font-bold tracking-wider text-foreground uppercase">
            Recurring Weekly Operating Hours
            <span className="rounded-full border border-success/20 bg-success/10 px-2.5 py-0.5 font-sans text-xs font-medium tracking-normal text-success normal-case">
              Africa/Algiers (UTC+1)
            </span>
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Set the standard open windows for each day on the half-hour. Bookable Slots come only from these hours.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            disabled={saveMutation.isPending || edited === null}
            onClick={() => {
              setEdited(null);
              setConfirmingIndex(null);
              message.clear();
            }}
          >
            Reset
          </Button>
          <Button type="button" className="min-h-11" disabled={saveMutation.isPending || edited === null} onClick={onSave}>
            {saveMutation.isPending ? "Saving Hours..." : "Save Operating Hours"}
          </Button>
        </div>
      </div>

      <FormBanner kind="success" message={message.success} />
      <FormBanner kind="error" message={message.error ? `Cannot save Operating Hours: ${message.error}` : null} />

      <div className="space-y-3">
        <h3 className={SECTION_TITLE_CLASS}>Configured Weekly Windows ({rules.length})</h3>

        {rules.length === 0 ? (
          <div className="space-y-2 rounded-xl border-2 border-dashed border-border p-8 text-center">
            <div className="text-3xl" aria-hidden="true">
              ⏰
            </div>
            <h4 className="text-sm font-semibold text-foreground">No Operating Hours configured</h4>
            <p className="mx-auto max-w-sm text-xs text-muted-foreground">Add weekly windows below to make this Pitch bookable by Teams.</p>
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map(({ rule, index }) => (
              <li
                key={rule.id ?? `${rule.dayOfWeek}-${rule.startMinute}-${rule.endMinute}-${index}`}
                className={cn("flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4", !rule.isActive && "opacity-60")}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-xs font-extrabold tracking-wider text-success uppercase">{DAYS_OF_WEEK[rule.dayOfWeek]}</span>
                    <div className="mt-0.5 font-mono text-base font-bold text-foreground">{formatTimeRange(rule.startMinute, rule.endMinute)}</div>
                    <span className="text-[10px] text-muted-foreground">{rule.endMinute - rule.startMinute} min</span>
                  </div>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                      rule.isActive ? "border-success/20 bg-success/10 text-success" : "border-border bg-muted text-muted-foreground",
                    )}
                  >
                    {rule.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-2.5">
                  <label className="flex min-h-11 cursor-pointer items-center gap-1.5 text-xs text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={rule.isActive}
                      onChange={() => edit(rules.map((r, i) => (i === index ? { ...r, isActive: !r.isActive } : r)))}
                      className="size-4"
                    />
                    <span>Active</span>
                  </label>

                  {confirmingIndex === index ? (
                    <div className="flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 p-1">
                      <span className="px-1 text-[10px] font-bold text-destructive">Remove window?</span>
                      <Button
                        type="button"
                        variant="destructive"
                        className="min-h-11"
                        aria-label="Confirm remove Operating Hours window"
                        onClick={() => {
                          edit(rules.filter((_, i) => i !== index));
                          setConfirmingIndex(null);
                        }}
                      >
                        Yes
                      </Button>
                      <Button type="button" variant="outline" className="min-h-11" aria-label="Cancel removing window" onClick={() => setConfirmingIndex(null)}>
                        No
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      className="min-h-11 text-destructive"
                      aria-label={`Remove window for ${DAYS_OF_WEEK[rule.dayOfWeek]} ${formatTimeRange(rule.startMinute, rule.endMinute)}`}
                      onClick={() => setConfirmingIndex(index)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={onAdd} className={SECTION_CLASS}>
        <h3 className={SECTION_TITLE_CLASS}>+ Add Operating Hours Window</h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label htmlFor="hours-day" className={FIELD_LABEL_CLASS}>
              Day of Week
            </label>
            <select id="hours-day" value={dayOfWeek} onChange={(e) => setDayOfWeek(Number(e.target.value))} className={SELECT_CLASS}>
              {DAYS_OF_WEEK.map((day, i) => (
                <option key={day} value={i}>
                  {day}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="hours-start" className={FIELD_LABEL_CLASS}>
              Start Time (Algiers)
            </label>
            <Input id="hours-start" type="time" step={1800} required value={startTime} onChange={(e) => setStartTime(e.target.value)} className="h-11 font-mono" />
          </div>
          <div>
            <label htmlFor="hours-end" className={FIELD_LABEL_CLASS}>
              End Time (Algiers)
            </label>
            <Input id="hours-end" type="time" step={1800} required value={endTime} onChange={(e) => setEndTime(e.target.value)} className="h-11 font-mono" />
          </div>
          <div className="flex flex-col justify-end gap-2">
            <label htmlFor="hours-active" className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
              <input id="hours-active" type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="size-4" />
              Enabled
            </label>
            <Button type="submit" variant="outline" className="min-h-11">
              Add to Schedule
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
