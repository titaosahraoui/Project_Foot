const HOUR_MS = 60 * 60 * 1000;

/** How long before its deadline a person is reminded of each action (Spec 21). */
export const REMINDER_HOURS = {
  answerChallenge: 2,
  requestBooking: 2,
  submitScore: 12,
  answerBookingRequest: 1,
  /** A proposal, for the Pitch Owner, and an offer, for its Host (Spec 27). */
  answerTournamentProposal: 12,
} as const;

/** With less time than this to act, the first notification was recent: no reminder. */
const MIN_HOURS_TO_ACT = 4;

/** Something one person has to do, from when they could until its deadline. */
export interface DueAction {
  from: Date;
  deadline: Date;
  hoursBefore: number;
}

/** When to remind, or null when the time to act is too short for a reminder. */
export function reminderTime({ from, deadline, hoursBefore }: DueAction): Date | null {
  if (deadline.getTime() - from.getTime() < MIN_HOURS_TO_ACT * HOUR_MS) return null;
  return new Date(deadline.getTime() - hoursBefore * HOUR_MS);
}

/** Whether now is between the reminder's time and the deadline. */
export function isReminderDue(action: DueAction, now: Date): boolean {
  const remindAt = reminderTime(action);
  return remindAt !== null && remindAt <= now && now < action.deadline;
}

/** The reminder jobs to queue when the worker starts: none for a deadline that has passed. */
export function pendingReminders(
  actions: ({ resourceId: string } & DueAction)[],
  now: Date,
): { resourceId: string; deadline: Date }[] {
  return actions.flatMap(({ resourceId, ...action }) => {
    const remindAt = reminderTime(action);
    return remindAt && now < action.deadline ? [{ resourceId, deadline: remindAt }] : [];
  });
}
