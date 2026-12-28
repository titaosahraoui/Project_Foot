import { spawn } from "node:child_process";
import type { Page } from "@playwright/test";
import { accounts, appPath, captureWindowsAlerts, expect, openAccountMenu, test } from "./fixtures";

/**
 * Closing the window (#318). The last test ends the app every other test shares, so this file runs
 * last of all, and its tests stay in this order.
 */

const pressClose = (page: Page) => page.getByRole("button", { name: "Close", exact: true }).click();

/** Asks Tauri: a page in a hidden window cannot tell. */
const windowIsVisible = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as { __TAURI_INTERNALS__: { invoke(command: string, args: object): Promise<boolean> } }
    ).__TAURI_INTERNALS__.invoke("plugin:window|is_visible", { label: "main" }),
  );

/** Starts the app again. It must exit by itself: only one instance runs. */
const startAgain = () =>
  new Promise<number | null>((done, fail) => {
    const second = spawn(appPath, [], { stdio: "ignore", timeout: 15_000 });
    second.once("error", fail);
    second.once("exit", done);
  });

test("closing hides the window for a Pitch Owner, and starting the app again opens it", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  const windowsAlerts = await captureWindowsAlerts(page);
  await pressClose(page);
  await expect.poll(() => windowIsVisible(page)).toBe(false);
  await expect.poll(windowsAlerts).toEqual([expect.stringMatching(/^FootConnect is still running: /)]);

  expect(await startAgain()).toBe(0);
  await expect.poll(() => windowIsVisible(page)).toBe(true);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  // Said once is enough.
  await pressClose(page);
  await expect.poll(() => windowIsVisible(page)).toBe(false);
  expect(await windowsAlerts()).toHaveLength(1);
});

test("a Pitch Owner's Settings keep the app running until turned off", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  const keepRunning = page.getByRole("switch", { name: "Keep running when I close the window" });

  await openAccountMenu(page, accounts.pitchOwner.name);
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(keepRunning).toBeChecked();
  // Only read here: turning it on would add the test build to this PC's startup apps.
  await expect(page.getByRole("switch", { name: "Start with Windows" })).toBeEnabled();

  await keepRunning.click();
  await page.reload();
  await openAccountMenu(page, accounts.pitchOwner.name);
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(keepRunning).not.toBeChecked();
});

test("closing quits for an Admin", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.admin);
  const closed = page.waitForEvent("close");
  await pressClose(page);
  await closed;
  expect(page.isClosed()).toBe(true);
});
