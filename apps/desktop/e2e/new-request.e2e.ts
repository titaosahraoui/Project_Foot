import { accounts, expect, signIn, signOut, test, testApi } from "./fixtures";

/** The dashboard refreshes itself (#277): a Booking request made on a phone reaches an open page. */

test("a new Booking request alerts the Pitch Owner on Today, with no click", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const alert = page.getByRole("listitem").filter({ hasText: "New Booking request" });
  // The queue has loaded, so what follows is an arrival. The seeded request was answered before this test.
  await expect(page.getByText("Nothing needs you right now.")).toBeVisible();
  await expect(nav.getByTestId("requests-badge")).toHaveCount(0);
  await expect(alert).toHaveCount(0);

  // Atlas Hydra FC books for its accepted challenge against El Biar Sporting (seed state 3).
  await testApi.requestBooking(accounts.player.email, "Hydra Arena");

  await expect(alert).toBeVisible({ timeout: 20_000 });
  await expect(alert).toContainText("Atlas Hydra FC");
  await expect(alert).toContainText("Hydra Arena");
  await expect(nav.getByTestId("requests-badge")).toHaveText("1");

  await alert.getByRole("button", { name: "Open Requests" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Booking requests" })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "El Biar Sporting" })).toBeVisible();
  await expect(alert).toHaveCount(0);

  // Seen once, it isn't raised again, here or at the next sign-in.
  await nav.getByRole("link", { name: "Today" }).click();
  await expect(alert).toHaveCount(0);
  await signOut(page, accounts.pitchOwner.name);
  await signIn(page, accounts.pitchOwner.email);
  await expect(nav.getByTestId("requests-badge")).toHaveText("1");
  await expect(alert).toHaveCount(0);
});
