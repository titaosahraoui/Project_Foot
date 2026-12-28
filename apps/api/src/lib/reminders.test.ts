import { describe, expect, it } from "vitest";
import { isReminderDue, pendingReminders, reminderTime } from "./reminders";

const deadline = new Date("2027-03-07T20:30:00.000Z");
const before = (hours: number, ms = 0) => new Date(deadline.getTime() - hours * 3_600_000 + ms);
const action = { from: before(24), deadline, hoursBefore: 2 };

describe("deadline reminders", () => {
  it("skips an action with under 4 hours to do it", () => {
    expect(reminderTime({ ...action, from: before(4) })).toEqual(before(2));
    expect(reminderTime({ ...action, from: before(4, 1) })).toBeNull();
    expect(isReminderDue({ ...action, from: before(4, 1) }, before(1))).toBe(false);
  });

  it("is due from its time until the deadline", () => {
    expect(isReminderDue(action, before(2, -1))).toBe(false);
    expect(isReminderDue(action, before(2))).toBe(true);
    expect(isReminderDue(action, before(0, -1))).toBe(true);
    expect(isReminderDue(action, deadline)).toBe(false);
  });

  it("queues a late reminder, but none once the deadline has passed", () => {
    const actions = [{ resourceId: "a", ...action }];
    expect(pendingReminders(actions, before(1))).toEqual([{ resourceId: "a", deadline: before(2) }]);
    expect(pendingReminders(actions, deadline)).toEqual([]);
  });
});
