import { expect, test } from "./fixtures";

/** Closing the window ends the app every other test shares, so this runs last of all. */

test("the Close button closes the app", async ({ dashboard }) => {
  const page = await dashboard.signedOut();
  const closed = page.waitForEvent("close");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await closed;
  expect(page.isClosed()).toBe(true);
});
