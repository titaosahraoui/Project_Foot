import { accounts, expect, test } from "./fixtures";

/** Direct Bookings (#328): a customer on the phone, from a click on the board to the end of the call. */

test("a click on the board adds a phone customer with the keyboard alone, and a clash shows the way out", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  const board = page.getByRole("region", { name: "Pitches today" });
  const freeTime = board.getByRole("button", { name: "New booking on Hydra Arena" });
  // 10:00, an hour and a bit below the top of the board. Hydra Arena is open and free every morning.
  const tenOClock = { x: 40, y: 74 };
  const form = page.getByRole("dialog", { name: "New booking" });

  await freeTime.click({ position: tenOClock });
  await expect(form.getByLabel("Kick-off")).toHaveValue("10:00");
  await expect(form.getByLabel("Customer")).toBeFocused();
  await page.keyboard.type("Yanis");
  await page.keyboard.press("Enter");
  await expect(form).toHaveCount(0);
  const yanis = board.getByRole("button", { name: /^10:00 to 11:00, Yanis, Hydra Arena, Direct/ });
  await expect(yanis).toBeVisible();
  await expect(page.getByRole("region", { name: "Today's numbers" })).toContainText("1 direct");

  // The same time again: the form says who has it, opens them, and keeps what was typed.
  await page.keyboard.press("Control+k");
  await page.getByRole("option", { name: "New booking" }).click();
  await form.getByLabel("Pitch").selectOption({ label: "Hydra Arena" });
  await form.getByLabel("Kick-off").selectOption("10:30");
  await form.getByLabel("Customer").fill("Lotfi");
  await page.keyboard.press("Enter");
  await expect(form.getByRole("alert")).toContainText("Yanis has 10:00 to 11:00.");
  await form.getByRole("button", { name: "Open the Direct Booking" }).click();
  const panel = page.getByRole("dialog", { name: "Yanis" });
  await panel.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(panel).toContainText("Direct, cancelled");
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(form.getByRole("alert")).toContainText("That time is free now.");
  await form.getByRole("button", { name: "Add booking" }).click();
  await expect(form).toHaveCount(0);

  await board.getByRole("button", { name: "List", exact: true }).click();
  const row = board.getByRole("row", { name: /Lotfi/ });
  await expect(row).toContainText("10:30 to 11:30");
  await expect(row).toContainText("Direct");
  await row.getByRole("button", { name: "Lotfi" }).click();
  const lotfi = page.getByRole("dialog", { name: "Lotfi" });
  await lotfi.getByRole("button", { name: "Paid", exact: true }).click();
  await expect(page.getByText("Marked as paid.")).toBeVisible();
  await lotfi.getByRole("button", { name: "Close" }).click();
  await expect(row).toContainText("Paid");

  // Leaves the day as it was for the other tests.
  await row.getByRole("button", { name: "Lotfi" }).click();
  await lotfi.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(lotfi).toContainText("Direct, cancelled");
  await lotfi.getByRole("button", { name: "Close" }).click();
  await expect(row).toHaveCount(0);
});
