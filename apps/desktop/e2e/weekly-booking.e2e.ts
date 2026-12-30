import type { Page } from "@playwright/test";
import { accounts, expect, test } from "./fixtures";

/** Weekly Bookings (#329): a group that plays every week, from adding it past a clash to stopping it. */

const DAY_MS = 86_400_000;
/** An Algiers day, YYYY-MM-DD. */
const dayIn = (days: number) => new Date(Date.now() + 3_600_000 + days * DAY_MS).toISOString().slice(0, 10);
const short = (day: string) => new Date(day).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

async function fillNewBooking(page: Page, { day, customer }: { day: string; customer: string }) {
  await page.getByRole("button", { name: "New booking", exact: true }).click();
  const form = page.getByRole("dialog", { name: "New booking" });
  await form.getByLabel("Pitch", { exact: true }).selectOption({ label: "Hydra Arena" });
  await form.getByLabel("Day", { exact: true }).fill(day);
  await form.getByLabel("Kick-off").selectOption("10:00");
  await form.getByLabel("Customer").fill(customer);
  return form;
}

test("a group is added every week past a clash, then extended from Today, changed and stopped", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  const [first, second, third, fourth] = [1, 8, 15, 22].map(dayIn) as [string, string, string, string];

  // Someone already has the second date.
  const single = await fillNewBooking(page, { day: second, customer: "Lotfi" });
  await single.getByRole("button", { name: "Add booking" }).click();
  await expect(single).toHaveCount(0);

  // Every date is on screen before saving, and the clash is left out only once the owner agrees.
  const form = await fillNewBooking(page, { day: first, customer: "Samir" });
  await form.getByRole("checkbox", { name: /^Repeat every/ }).click();
  await form.getByLabel("Until").fill(third);
  const dates = form.getByRole("region", { name: "Dates" });
  await expect(dates).toContainText("3 dates, 1 taken or closed");
  await expect(dates.getByRole("listitem").filter({ hasText: short(second) })).toContainText("Direct Booking, 10:00 to 11:00");
  await expect(dates.getByRole("list", { name: "Free" }).getByRole("listitem")).toHaveText([short(first), short(third)]);
  await form.getByRole("button", { name: "Add booking" }).click();
  await expect(form.getByRole("alert")).toContainText("1 date is taken or closed.");
  await form.getByRole("button", { name: "Leave out 1, add 2" }).click();
  await expect(form).toHaveCount(0);

  // Today warns, and Extend works from there.
  const ending = page.getByRole("region", { name: "Weekly Bookings ending" });
  const row = ending.getByRole("listitem").filter({ hasText: "Samir" });
  await expect(row).toContainText("10:00, Samir: 2 dates left");
  await row.getByRole("button", { name: /^Extend/ }).click();
  const extend = page.getByRole("dialog", { name: "Extend Samir" });
  await extend.getByLabel("Until").fill(fourth);
  await expect(extend.getByRole("region", { name: "Dates" })).toContainText("1 date");
  await extend.getByRole("button", { name: "Extend" }).click();
  await expect(extend).toHaveCount(0);
  await expect(row).toContainText("3 dates left");

  // The Schedule marks its dates, and one of them changes the following ones too.
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  await navigation.getByRole("link", { name: "SCHEDULE" }).click();
  await page.getByRole("group", { name: "Pitch" }).getByRole("button", { name: /Hydra Arena/ }).click();
  // The Schedule's week starts on Sunday, so tomorrow can be in the next one.
  if (new Date(first).getUTCDay() === 0) await page.getByRole("button", { name: "Next week" }).click();
  await page.getByRole("button", { name: /Samir/ }).click();
  const panel = page.getByRole("dialog", { name: "Samir" });
  await expect(panel).toContainText("Repeats every week");
  await panel.getByRole("button", { name: "Change" }).click();
  await panel.getByLabel("This and the following dates").check();
  await expect(panel.getByLabel("Kick-off")).toHaveCount(0);
  await panel.getByLabel("Price").fill("3000");
  await panel.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("This and the following dates changed.")).toBeVisible();
  await expect(panel).toContainText("3 dates left");

  await panel.getByRole("button", { name: "Stop" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Stop" }).click();
  await expect(panel).toContainText("Direct, cancelled");
  await expect(panel).toContainText("Stopped on");
  await panel.getByRole("button", { name: "Close" }).click();
  await navigation.getByRole("link", { name: "TODAY" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(ending.getByText("Samir")).toHaveCount(0);
});
