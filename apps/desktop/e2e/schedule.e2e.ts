import { accounts, expect, signIn, test } from "./fixtures";

/** Schedule (#123): a Pitch's week renders, and a Booking in it opens. */

test("the Schedule shows a Pitch's week and opens a Booking", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "SCHEDULE" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pitch Schedule" })).toBeVisible();

  await page.getByRole("group", { name: "Pitch" }).getByRole("button", { name: /Casbah Indoor Five/ }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("pitchId")).not.toBeNull();
  // The week's totals, and its seven days from Sunday.
  await expect(page.getByText(/\d+ Confirmed/)).toBeVisible();
  await expect(page.getByRole("region", { name: /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), / })).toHaveCount(7);

  // Tonight's match (Kouba Stars v Cheraga United) falls in the current week.
  await page.getByRole("button", { name: /Kouba Stars/ }).click();
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText("Casbah Indoor Five");
  await expect(panel).toContainText("Cheraga United");
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
});
