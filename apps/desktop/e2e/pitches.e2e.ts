import { accounts, expect, signIn, test } from "./fixtures";

/** Pitches (#124): create a Pitch with two Game Options, then edit its details and Booking Settings. */

test("a Pitch Owner creates a Pitch, then edits it", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "PITCHES" }).click();
  await page.getByRole("link", { name: "New Pitch" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New Pitch" })).toBeVisible();

  await page.getByLabel("Name", { exact: true }).fill("Stade E2E");
  await page.getByLabel("Street address").fill("12 Rue Didouche Mourad");
  await page.getByLabel("Map position").fill("36.7538, 3.0588");

  // A missing price is refused before anything is sent, next to its field.
  await page.getByRole("button", { name: "Create Pitch" }).click();
  await expect(page.getByText("Game Option 1: enter a price above 0, in whole dinars.")).toBeVisible();

  await page.getByLabel("Price").first().fill("3000");
  await page.getByRole("button", { name: "Add Game Option" }).click();
  await page.getByLabel("Price").nth(1).fill("4500");
  await page.getByRole("button", { name: "Create Pitch" }).click();

  // The new Pitch's page opens on Operating Hours, visible with its two Game Options.
  await expect(page.getByRole("heading", { level: 1, name: "Stade E2E" })).toBeVisible();
  expect(new URL(page.url()).pathname).toMatch(/^\/pitches\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Visible to Players")).toBeVisible();
  await expect(page.getByText("from 3,000 DZD")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Operating Hours and Closures" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("Stade E2E is created. Set its Operating Hours so Players can book it.")).toBeVisible();

  // Game Options: one active Game Option per Format and length, and a price edit on an inactive one.
  await page.getByRole("tab", { name: "Game Options" }).click();
  await page.getByLabel("Price", { exact: true }).fill("3500");
  await page.getByRole("button", { name: "Add Game Option" }).click();
  await expect(page.getByText("This Pitch already has an active 5v5, 60 min Game Option.")).toBeVisible();

  await page.getByRole("button", { name: "Deactivate 5v5, 60 min" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByText("5v5, 60 min is deactivated.")).toBeVisible();
  await page.getByRole("button", { name: "Add Game Option" }).click();
  await expect(page.getByText("5v5, 60 min added.")).toBeVisible();

  const inactive = page
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Reactivate 5v5, 60 min" }) })
    .filter({ hasNot: page.getByRole("button", { name: "Deactivate 5v5, 60 min" }) });
  await inactive.getByRole("button", { name: "Edit the price of 5v5, 60 min" }).click();
  await inactive.getByLabel("Price for 5v5, 60 min").fill("3200");
  await inactive.getByLabel("Price for 5v5, 60 min").press("Enter");
  await expect(page.getByText("5v5, 60 min now costs 3,200 DZD.")).toBeVisible();

  await page.getByRole("tab", { name: "Details" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Stade E2E Renamed");
  await page.getByRole("button", { name: "Save Pitch details" }).click();
  await expect(page.getByText("Pitch details saved.")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Stade E2E Renamed" })).toBeVisible();

  // The tab is written to the URL, so a reload stays on it.
  await page.getByRole("tab", { name: "Booking Settings" }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("tab")).toBe("booking-settings");
  await page.getByLabel("Latest booking before kick-off").selectOption("240");
  await page.getByRole("button", { name: "Save booking rules" }).click();
  await expect(page.getByText("Booking rules saved.")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("tab", { name: "Booking Settings" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByLabel("Latest booking before kick-off")).toHaveValue("240");

  // The list shows the new name (one Pitch list key for every screen).
  await page.getByRole("link", { name: "Pitches", exact: true }).first().click();
  await expect(page.getByRole("link", { name: "Manage Stade E2E Renamed" })).toBeVisible();
});
