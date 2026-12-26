import { accounts, expect, test } from "./fixtures";

/** Today (#169): the day's numbers, the Pitch board with its list, and what needs the owner. */

test("Today shows the day's numbers, the Pitch board and what needs the owner", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await expect(page.getByRole("region", { name: "Today's numbers" })).toContainText("Bookings today");

  // The seeded request (Casbah United v Bab El Oued FC, seed state 4) opens in the Booking panel.
  const actions = page.getByRole("region", { name: "Needs your action" });
  await actions.getByRole("button", { name: /Answer the request/ }).first().click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("button", { name: "Confirm Booking" })).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();

  // Kouba Stars v Cheraga United at Casbah Indoor Five tonight (seed state 5b).
  const board = page.getByRole("region", { name: "Pitches today" });
  await board.getByRole("button", { name: /Casbah Indoor Five/ }).first().click();
  await expect(page.getByRole("dialog")).toContainText("Casbah Indoor Five");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await board.getByRole("button", { name: "List", exact: true }).click();
  await expect(board.getByRole("table")).toContainText("Casbah Indoor Five");
});
