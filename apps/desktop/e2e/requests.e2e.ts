import { accounts, expect, signIn, test } from "./fixtures";

/** Requests (#121): the seeded Booking awaiting the owner is confirmed from the queue. */

test("a Pitch Owner confirms a pending Booking request", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByTestId("requests-badge")).toHaveText("1");
  await nav.getByRole("link", { name: "REQUESTS" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Booking Requests" })).toBeVisible();

  // Casbah United v Bab El Oued FC at Hydra Arena (seed state 4).
  const request = page.getByRole("listitem").filter({ hasText: "Hydra Arena" });
  await expect(request).toContainText("Casbah United");
  await expect(request).toContainText("Bab El Oued FC");
  await request.getByRole("button", { name: "Confirm", exact: true }).click();

  await expect(page.getByText("Booking confirmed. Both Captains get a notification.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No Pending Booking Requests" })).toBeVisible();
  await expect(nav.getByTestId("requests-badge")).toHaveCount(0);
});
