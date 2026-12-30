import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { WeeklyBooking, WeeklyBookingCheck } from "@footconnect/shared";
import { invalidateOwnerBookingQueries } from "@/lib/bookingQueries";
import { useCommandKeys } from "@/lib/idempotency";
import { LIVE_REFRESH_MS } from "@/lib/liveRefresh";
import { queryKeys } from "@/lib/queryKeys";
import { planWeeklyDates, readWeeklyCheck, type WeeklyPlan } from "@/lib/weeklyBookings";

type Agreed = Pick<WeeklyPlan, "leaveOut" | "acceptWarnings">;

interface UseWeeklyDatesOptions<Target> {
  /** What to check, or null while the form can't say. */
  target: Target | null;
  check: (target: Target) => Promise<WeeklyBookingCheck>;
  save: (target: Target, agreed: Agreed, keyFor: (command: string) => string) => Promise<WeeklyBooking>;
  /** `added` is how many dates were agreed to. */
  onSaved: (weekly: WeeklyBooking, added: number) => void;
}

/**
 * The dates of a new or extended Weekly Booking: checked as the form changes, and saved only once the owner has
 * agreed to what stands in the way. The first `submit` asks, and the next one about the same list saves.
 */
export function useWeeklyDates<Target extends Parameters<typeof queryKeys.weeklyBookingCheck>[0]>({ target, check, save, onSaved }: UseWeeklyDatesOptions<Target>) {
  const queryClient = useQueryClient();
  const { keyFor } = useCommandKeys();
  const [asked, setAsked] = useState<string | null>(null);

  const queryKey = queryKeys.weeklyBookingCheck(target);
  // Kept fresh: a date that was freed meanwhile must not be left out on an old answer.
  const query = useQuery({ queryKey, queryFn: () => check(target!), enabled: target !== null, refetchInterval: LIVE_REFRESH_MS });
  const plan = target && query.data ? planWeeklyDates(query.data) : null;

  const saving = useMutation({
    mutationFn: ({ leaveOut, acceptWarnings }: Agreed & { adds: number }) => save(target!, { leaveOut, acceptWarnings }, keyFor),
    onSuccess: async (weekly, { adds }) => {
      onSaved(weekly, adds);
      // Answered: checked again, these dates would clash with themselves.
      queryClient.removeQueries({ queryKey });
      await invalidateOwnerBookingQueries(queryClient);
    },
    onError: async (err) => {
      const changed = readWeeklyCheck(err);
      if (changed) {
        queryClient.setQueryData(queryKey, changed);
        setAsked(planWeeklyDates(changed).question);
      }
      await invalidateOwnerBookingQueries(queryClient);
    },
  });
  const refused = saving.isError && readWeeklyCheck(saving.error) !== null;
  const failed = saving.isError && !refused;

  return {
    plan,
    isChecking: target !== null && query.isLoading,
    checkFailed: target !== null && query.isError && !plan,
    checkAgain: () => void query.refetch(),
    /** The plan the owner is asked to agree to, once they tried to save it. */
    asking: plan && plan.question !== null && plan.question === asked ? plan : null,
    /** Someone took a date between the check and saving. */
    refused,
    isSaving: saving.isPending,
    error: failed ? saving.error?.message || "The dates could not be saved. Try again." : null,
    submit() {
      if (saving.isPending || !target) return;
      // The answer was lost, so these dates may be saved already and clash with themselves: send the same again.
      if (failed && saving.variables) return saving.mutate(saving.variables);
      if (!plan) return;
      if (plan.adds === 0 || (plan.question !== null && plan.question !== asked)) return setAsked(plan.question);
      saving.mutate({ leaveOut: plan.leaveOut, acceptWarnings: plan.acceptWarnings, adds: plan.adds });
    },
    /** Other dates: the last answer is no longer about them. */
    reset() {
      setAsked(null);
      saving.reset();
    },
  };
}

export type WeeklyDatesState = ReturnType<typeof useWeeklyDates>;
