import { accounts, captureWindowsAlerts, expect, signIn, signOut, test, testApi } from "./fixtures";

/**
 * The dashboard refreshes itself (#277): a Booking request made on a phone reaches an open page. With
 * the window minimized, Windows shows it too (#317). The window stays minimized for the tests after.
 */

test("a new Booking request alerts the Pitch Owner on Today, with no click", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const alert = page.getByRole("listitem").filter({ hasText: "New Booking request" });
  // Needs your action shows once the queue has loaded, so what follows is an arrival. The seeded request was answered
  // before this test, the seeded tournament proposal still waits.
  await expect(page.getByRole("link", { name: "Answer a tournament proposal" })).toBeVisible();
  await expect(nav.getByTestId("requests-badge")).toHaveText("1");
  await expect(alert).toHaveCount(0);

  const windowsAlerts = await captureWindowsAlerts(page);
  await page.getByRole("button", { name: "Minimize", exact: true }).click();

  // Atlas Hydra FC books for its accepted challenge against El Biar Sporting (seed state 3).
  await testApi.requestBooking(accounts.player.email, "Hydra Arena");

  await expect(alert).toBeVisible({ timeout: 20_000 });
  await expect(alert).toContainText("Atlas Hydra FC");
  await expect(alert).toContainText("Hydra Arena");
  await expect(nav.getByTestId("requests-badge")).toHaveText("2");

  await expect.poll(windowsAlerts).toEqual([
    expect.stringMatching(/^New Booking request: Atlas Hydra FC vs El Biar Sporting · Hydra Arena, .*\d\d:\d\d$/),
  ]);

  await alert.getByRole("button", { name: "Open Requests" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Requests" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem").filter({ hasText: "El Biar Sporting" })).toBeVisible();
  await expect(alert).toHaveCount(0);

  // Seen once, it isn't raised again, here or at the next sign-in.
  await nav.getByRole("link", { name: "Today" }).click();
  await expect(alert).toHaveCount(0);
  await signOut(page, accounts.pitchOwner.name);
  await signIn(page, accounts.pitchOwner.email);
  await expect(nav.getByTestId("requests-badge")).toHaveText("2");
  await expect(alert).toHaveCount(0);
});
