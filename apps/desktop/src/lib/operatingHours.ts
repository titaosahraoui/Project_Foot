import { minutesToTimeString, type SetPitchAvailabilityRulesInput } from "@footconnect/shared";

export const DAYS_OF_WEEK = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;

/** One Operating Hours window being edited: a weekday and a start and end in minutes-of-day, Algiers time. */
export interface HoursRule {
  /** Set for a rule the API already holds. */
  id?: string;
  /** 0 is Sunday. */
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  isActive: boolean;
}

/** The add form as typed. */
export interface NewHoursRuleForm {
  dayOfWeek: number;
  /** "HH:mm", as a time input gives it. */
  startTime: string;
  endTime: string;
  isActive: boolean;
}

export type AddRuleResult = { ok: true; rules: HoursRule[] } | { ok: false; error: string };

const TIME_PATTERN = /^([01]\d|2[0-3]|24):([0-5]\d)$/;

/** "09:30" as 570. null when it is not HH:mm. "24:00" (midnight at the end of the day) is 1440. */
function parseTime(text: string): number | null {
  const match = TIME_PATTERN.exec(text);
  if (!match) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return minutes > 1440 ? null : minutes;
}

const label = (rule: HoursRule) => `${minutesToTimeString(rule.startMinute)}–${minutesToTimeString(rule.endMinute)}`;

/**
 * The first overlap among the active rules of a weekday, as copy ("Conflict on Tuesday: rule (09:00–12:00)
 * overlaps with (11:00–13:00)."), or null. Windows that only touch (12:00 ends, 12:00 starts) are fine.
 */
export function findRuleConflict(rules: readonly HoursRule[]): string | null {
  for (let day = 0; day < DAYS_OF_WEEK.length; day++) {
    const sorted = rules.filter((r) => r.isActive && r.dayOfWeek === day).sort((a, b) => a.startMinute - b.startMinute);
    // The latest end so far catches a long rule that swallows several short ones.
    let widest = sorted[0];
    for (const next of sorted.slice(1)) {
      if (widest && widest.endMinute > next.startMinute) {
        return `Conflict on ${DAYS_OF_WEEK[day]}: rule (${label(widest)}) overlaps with (${label(next)}).`;
      }
      if (!widest || next.endMinute > widest.endMinute) widest = next;
    }
  }
  return null;
}

/** The add form as a new rule appended to `rules`, or the first problem to show. */
export function addOperatingHoursRule(rules: readonly HoursRule[], form: NewHoursRuleForm): AddRuleResult {
  const startMinute = parseTime(form.startTime);
  const endMinute = parseTime(form.endTime);
  if (startMinute === null || endMinute === null) {
    return { ok: false, error: "Invalid time format. Please use HH:mm (e.g. 09:00)." };
  }
  if (startMinute % 30 !== 0 || endMinute % 30 !== 0) {
    return { ok: false, error: "Operating Hours must start and end on the half-hour (:00 or :30)." };
  }
  if (endMinute <= startMinute) return { ok: false, error: "End time must be after start time." };
  if (endMinute - startMinute < 30) {
    return { ok: false, error: "Operating Hours window must be at least 30 minutes long." };
  }

  const next = [...rules, { dayOfWeek: form.dayOfWeek, startMinute, endMinute, isActive: form.isActive }];
  const conflict = findRuleConflict(next);
  return conflict ? { ok: false, error: conflict } : { ok: true, rules: next };
}

/** The rules as the body that replaces all of a Pitch's Operating Hours. */
export function toSetRulesInput(rules: readonly HoursRule[]): SetPitchAvailabilityRulesInput {
  return {
    rules: rules.map(({ dayOfWeek, startMinute, endMinute, isActive }) => ({ dayOfWeek, startMinute, endMinute, isActive })),
  };
}
