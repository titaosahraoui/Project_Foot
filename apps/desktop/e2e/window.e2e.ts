import type { Page } from "@playwright/test";
import { accounts, expect, test } from "./fixtures";

/** The window the app draws itself (#278): its buttons, its drag strip and what opens below them. */

const APP_BAR_HEIGHT = 44;

// An open dialog hides everything outside it from assistive technology, the window buttons included.
const windowButton = (page: Page, name: string) => page.getByRole("button", { name, exact: true, includeHidden: true });

/** A double-click on the strip. A real mouse double-click would start an operating system drag. */
const doubleClickStrip = (page: Page, x: number) =>
  page.evaluate(
    ([left, top]) =>
      document
        .elementFromPoint(left!, top!)!
        .dispatchEvent(new MouseEvent("mousedown", { button: 0, detail: 2, bubbles: true, composed: true, cancelable: true })),
    [x, APP_BAR_HEIGHT / 2],
  );

/** Leaves the shared window as the next test expects it: not maximized, at its opening size. */
test.afterEach(async ({ dashboard }) => {
  const { page } = dashboard;
  await expect(windowButton(page, "Maximize").or(windowButton(page, "Restore"))).toBeVisible();
  if (await windowButton(page, "Restore").isVisible()) await windowButton(page, "Restore").click();
  await expect(windowButton(page, "Maximize")).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 800 });
});

test("the window buttons maximize and restore the window", async ({ dashboard }) => {
  const page = await dashboard.signedOut();
  await windowButton(page, "Maximize").click();
  await windowButton(page, "Restore").click();
  await expect(windowButton(page, "Maximize")).toBeVisible();
});

test("double-clicking the top strip maximizes the window", async ({ dashboard }) => {
  const page = await dashboard.signedOut();
  await doubleClickStrip(page, 300);
  await expect(windowButton(page, "Restore")).toBeVisible();
});

test("the window buttons stay when the app fails to render", async ({ dashboard }) => {
  const page = await dashboard.signedOut();
  await page.evaluate(() => document.getElementById("root")!.remove());
  await windowButton(page, "Maximize").click();
  await expect(windowButton(page, "Restore")).toBeVisible();
});

test("sign in fills the window without a scrollbar", async ({ dashboard }) => {
  const page = await dashboard.signedOut();
  await page.setViewportSize({ width: 1024, height: 640 });
  const sizes = await page.evaluate(() => {
    const main = document.querySelector("#main-content")!;
    return {
      page: document.documentElement.scrollHeight - innerHeight,
      main: main.scrollHeight - main.clientHeight,
      top: main.getBoundingClientRect().top,
    };
  });
  expect(sizes).toEqual({ page: 0, main: 0, top: APP_BAR_HEIGHT });
});

async function openBookingPanel(page: Page) {
  const actions = page.getByRole("region", { name: "Needs your action" });
  await actions.getByRole("button", { name: /Answer the request/ }).first().click();
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("button", { name: "Confirm Booking" })).toBeVisible();
  return panel;
}

test("the Booking panel opens below the app bar", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await openBookingPanel(page);
  const box = (slot: string) =>
    page.locator(`[data-slot="${slot}"]`).evaluate((element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top, gapBelow: innerHeight - bottom };
    });
  expect(await box("sheet-content")).toEqual({ top: APP_BAR_HEIGHT, gapBelow: 0 });
  expect(await box("sheet-overlay")).toEqual({ top: APP_BAR_HEIGHT, gapBelow: 0 });
});

test("the window buttons work while the Booking panel is open", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  const panel = await openBookingPanel(page);
  const search = (await page.locator("[data-app-bar-tool]").last().boundingBox())!;

  await windowButton(page, "Maximize").click();
  await windowButton(page, "Restore").click();
  await expect(windowButton(page, "Maximize")).toBeVisible();
  await expect(panel).toBeVisible();

  // Over Search too: while a panel is open the whole bar only moves the window.
  await doubleClickStrip(page, search.x + search.width / 2);
  await expect(windowButton(page, "Restore")).toBeVisible();
  await expect(panel).toBeVisible();
  await expect(page.getByPlaceholder("Search pages and Pitches")).toHaveCount(0);
});

test("the window buttons work while the command palette is open", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await page.keyboard.press("Control+k");
  const input = page.getByPlaceholder("Search pages and Pitches");
  await expect(input).toBeVisible();
  await windowButton(page, "Maximize").click();
  await expect(windowButton(page, "Restore")).toBeVisible();
  await expect(input).toBeVisible();
});
