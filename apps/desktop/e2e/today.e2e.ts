import { accounts, expect, signIn, test } from "./fixtures";

/** Today (#122): the Needs Action strip, and the day's timeline opening the Booking panel. */

test("the Needs Action strip leads to the request, and a timeline Booking opens its panel", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  const strip = page.getByRole("region", { name: "Needs Action Strip" });
  await expect(strip.getByRole("heading", { name: /NEEDS ACTION \(\d+\)/ })).toBeVisible();
  await expect(strip.getByText("Booking Confirmation")).toBeVisible();
  await strip.getByRole("link", { name: "Review Request →" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Booking Requests" })).toBeVisible();
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "TODAY" }).click();

  // Kouba Stars v Cheraga United at Casbah Indoor Five tonight (seed state 5b).
  const timeline = page.getByRole("list", { name: "Today's bookings timeline" });
  await timeline.getByRole("listitem").filter({ hasText: "Kouba Stars" }).getByRole("button", { name: "Booking Details →" }).click();
  // The Booking panel: the two Teams are its title, the Pitch sits in its description.
  const panel = page.getByRole("dialog");
  await expect(panel).toContainText("Casbah Indoor Five");
  await expect(panel).toContainText("Kouba Stars");
  await expect(panel).toContainText("Cheraga United");
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toHaveCount(0);
});
