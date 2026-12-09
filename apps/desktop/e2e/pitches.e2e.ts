import { accounts, expect, signIn, test } from "./fixtures";

/** Pitches (#124): create a Pitch with two Game Options, then edit its details and Booking Settings. */

test("a Pitch Owner creates a Pitch, then edits it", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "PITCHES" }).click();
  await page.getByRole("link", { name: "+ Add New Pitch" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New Pitch" })).toBeVisible();

  await page.getByLabel("Pitch Name *").fill("Stade E2E");
  await page.getByLabel("Address *").fill("12 Rue Didouche Mourad");

  // A price of zero is refused before anything is sent.
  await page.getByLabel("Price (DZD) *").fill("0");
  await page.getByRole("button", { name: "Create Pitch" }).click();
  await expect(page.getByRole("alert")).toHaveText("All Game Option prices must be greater than zero.");

  await page.getByLabel("Price (DZD) *").fill("4500");
  await page.getByRole("button", { name: "+ Add Option" }).click();
  await page.getByRole("button", { name: "Create Pitch" }).click();

  // The new Pitch's page, on the Details tab, visible with its two Game Options.
  await expect(page.getByRole("heading", { level: 1, name: "Stade E2E" })).toBeVisible();
  expect(new URL(page.url()).pathname).toMatch(/^\/pitches\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Visible to Players")).toBeVisible();
  await expect(page.getByText("from 3,000 DZD")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Details" })).toHaveAttribute("aria-selected", "true");

  await page.getByLabel("Pitch Name *").fill("Stade E2E Renamed");
  await page.getByRole("button", { name: "Save Pitch Details" }).click();
  await expect(page.getByRole("status")).toHaveText("✓ Pitch details updated successfully.");
  await expect(page.getByRole("heading", { level: 1, name: "Stade E2E Renamed" })).toBeVisible();

  // The tab is written to the URL, so a reload stays on it.
  await page.getByRole("tab", { name: "Booking Settings" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("tab")).toBe("booking-settings");
  await page.getByLabel("Booking Lead Time *").selectOption("240");
  await page.getByRole("button", { name: "Save Booking Settings" }).click();
  await expect(page.getByRole("status")).toHaveText("✓ Booking settings saved successfully.");

  await page.reload();
  await expect(page.getByRole("tab", { name: "Booking Settings" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Booking Lead Time *")).toHaveValue("240");

  // The list shows the new name (one Pitch list key for every screen).
  await page.getByRole("link", { name: "Pitches", exact: true }).first().click();
  await expect(page.getByRole("link", { name: "Manage Stade E2E Renamed" })).toBeVisible();
});
