import { accounts, expect, test } from "./fixtures";

/** The dashboard frame (#120): the sidebar, the Requests badge and the page header. */

test("a Pitch Owner moves between the owner pages from the sidebar", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "TODAY" })).toHaveAttribute("aria-current", "page");
  // The seeded Pitch Owner has one Booking request to answer.
  await expect(nav.getByTestId("requests-badge")).toHaveText("1");
  await expect(nav.getByText("Admin", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^\d{2}:\d{2} in Algiers$/)).toBeVisible();

  for (const [label, heading] of [
    ["REQUESTS", "Booking Requests"],
    ["SCHEDULE", "Pitch Schedule"],
    ["PITCHES", "Pitches"],
    ["TODAY", "Today"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
  }
});

test("the sidebar stays collapsed after the owner collapsed it and changed page", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);

  const sidebar = page.locator('[data-slot="sidebar"][data-state]');
  await page.getByRole("button", { name: "Toggle Sidebar" }).first().click();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: "Pitches" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pitches" })).toBeVisible();
  await expect(sidebar).toHaveAttribute("data-state", "collapsed");
});
