import { accounts, expect, test } from "./fixtures";

/** The dashboard frame (#120): the sidebar, the Requests badge and the page header. */

test("a Pitch Owner moves between the owner pages from the sidebar", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(nav.getByRole("link", { name: "TODAY" })).toHaveAttribute("aria-current", "page");
  // The seeded Pitch Owner has a Booking request and a tournament proposal to answer.
  await expect(nav.getByTestId("requests-badge")).toHaveText("2");
  await expect(nav.getByText("Admin", { exact: true })).toHaveCount(0);
  await expect(page.getByText(/^\d{2}:\d{2} in Algiers$/)).toBeVisible();

  for (const [label, heading] of [
    ["REQUESTS", "Requests"],
    ["SCHEDULE", "Pitch Schedule"],
    ["TOURNAMENTS", "Tournaments"],
    ["PITCHES", "Pitches"],
    ["INSIGHTS", "Insights"],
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

const SMALLEST_WINDOW = { width: 1024, height: 640 };

test.afterEach(async ({ dashboard }) => {
  await dashboard.page.setViewportSize({ width: 1280, height: 800 });
});

test("the app bar holds the logo, the sidebar toggle, Search and the clock", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);

  const bar = page.locator('[data-slot="app-bar"]');
  await expect(bar.getByText("FootConnect", { exact: true })).toBeVisible();
  await expect(bar.getByRole("button", { name: "Toggle Sidebar" })).toBeVisible();
  await expect(bar.getByText(/^\d{2}:\d{2} in Algiers$/)).toBeVisible();

  const main = page.locator("#main-content");
  await expect(main.getByRole("button", { name: /^Search/ })).toHaveCount(0);
  await expect(main.getByText(/in Algiers$/)).toHaveCount(0);

  await bar.getByRole("button", { name: /^Search/ }).click();
  await expect(page.getByPlaceholder("Search pages and Pitches")).toBeVisible();
});

test("nothing in the app bar overlaps at the smallest window", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await page.setViewportSize(SMALLEST_WINDOW);
  const bar = page.locator('[data-slot="app-bar"]');
  const parts = [
    bar.getByText("FootConnect", { exact: true }),
    bar.getByRole("button", { name: "Toggle Sidebar" }),
    bar.getByRole("button", { name: /^Search/ }),
    bar.getByText(/in Algiers$/),
    page.getByRole("button", { name: "Minimize", exact: true }),
    page.getByRole("button", { name: "Maximize", exact: true }),
    page.getByRole("button", { name: "Close", exact: true }),
  ];
  const expectInOrder = async () => {
    let edge = 0;
    for (const part of parts) {
      const box = (await part.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(edge);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.y + box.height).toBeLessThanOrEqual(44);
      edge = box.x + box.width;
    }
    expect(edge).toBeLessThanOrEqual(SMALLEST_WINDOW.width);
  };
  await expectInOrder();
  await bar.getByRole("button", { name: "Toggle Sidebar" }).click();
  await expect(page.locator('[data-slot="sidebar"][data-state]')).toHaveAttribute("data-state", "collapsed");
  await expectInOrder();
});

test("Page Down scrolls the page panel", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await page.setViewportSize(SMALLEST_WINDOW);
  await expect(page.getByRole("region", { name: "Pitches today" })).toBeVisible();

  await page.keyboard.press("PageDown");
  await expect.poll(() => page.locator("#main-content").evaluate((main) => main.scrollTop)).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeInViewport();
});

test("Page Down scrolls the page after a click on the app's frame", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await page.setViewportSize(SMALLEST_WINDOW);
  await expect(page.getByRole("region", { name: "Pitches today" })).toBeVisible();
  const main = page.locator("#main-content");

  const frame = [
    page.locator('[data-slot="app-bar"]').getByRole("button", { name: "Toggle Sidebar" }),
    page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "TODAY" }),
    page.getByRole("button", { name: "Maximize", exact: true }),
  ];
  for (const part of frame) {
    await main.evaluate((element) => (element.scrollTop = 0));
    // Focus as a click leaves it, without collapsing the sidebar or resizing the window.
    await part.focus();
    await page.keyboard.press("PageDown");
    await expect.poll(() => main.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  }
});

test("Page Down scrolls the Pitch board after a click on it", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await page.setViewportSize(SMALLEST_WINDOW);
  const hours = page.getByRole("region", { name: "Pitches today" }).locator(".sticky.left-0").first();
  await expect(hours).toBeVisible();
  const board = hours.locator("xpath=../..");
  await board.evaluate((element) => {
    element.scrollIntoView({ block: "center" });
    element.scrollTop = 0;
  });

  const box = (await board.boundingBox())!;
  await page.mouse.click(box.x + 20, box.y + 100);
  const before = await page.locator("#main-content").evaluate((main) => main.scrollTop);
  await page.keyboard.press("PageDown");
  await expect.poll(() => board.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  expect(await page.locator("#main-content").evaluate((main) => main.scrollTop)).toBe(before);
});

test("the page header covers what scrolls under it, with a quiet scrollbar", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.pitchOwner);
  await page.setViewportSize(SMALLEST_WINDOW);
  await expect(page.getByRole("region", { name: "Pitches today" })).toBeVisible();

  // The board's hour column passes behind the page title.
  const covered = await page.locator("#main-content").evaluate((main) => {
    main.scrollTop = main.scrollHeight;
    const gutter = main.querySelector("section .sticky.left-0")!.getBoundingClientRect();
    const header = main.querySelector("header")!;
    const { top, bottom } = header.getBoundingClientRect();
    return gutter.top < bottom && header.contains(document.elementFromPoint(gutter.left + gutter.width / 2, (top + bottom) / 2));
  });
  expect(covered).toBe(true);
  // A transparent track: the browser's own is light grey on the dark page.
  expect(await page.locator("#main-content").evaluate((main) => getComputedStyle(main).scrollbarColor)).toMatch(/rgba\(0, 0, 0, 0\)$/);
});
