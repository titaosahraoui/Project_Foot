import { accounts, expect, test } from "./fixtures";

/** Requests (#121): the seeded Booking awaiting the owner is confirmed from the queue. */

test("a Pitch Owner confirms a pending Booking request", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  // The Booking request and the seeded tournament proposal.
  await expect(nav.getByTestId("requests-badge")).toHaveText("2");
  await nav.getByRole("link", { name: "REQUESTS" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Requests" })).toBeVisible();

  // Casbah United v Bab El Oued FC at Hydra Arena (seed state 4).
  const request = page.getByRole("listitem").filter({ hasText: "Casbah United" }).filter({ hasText: "Bab El Oued FC" });
  await expect(request).toContainText("Hydra Arena");

  // A decline needs a reason, and saying so reaches a screen reader. Back out without declining.
  await request.getByRole("button", { name: "Decline", exact: true }).click();
  const panel = page.getByRole("dialog");
  await panel.getByRole("button", { name: "Decline request" }).click();
  await expect(panel.getByRole("alert").filter({ hasText: "Tell the Organizer why you're declining." })).toBeVisible();
  await expect(panel.getByLabel("Reason for the Organizer")).toBeFocused();
  await panel.getByRole("button", { name: "Back" }).click();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);

  await request.getByRole("button", { name: "Confirm", exact: true }).click();

  await expect(page.getByText("Booking confirmed. Both Captains get a notification.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No Pending Booking Requests" })).toBeVisible();
  await expect(nav.getByTestId("requests-badge")).toHaveText("1");
});
