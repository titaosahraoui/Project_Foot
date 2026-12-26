import { accounts, expect, expectSignedInAs, openAccountMenu, openPath, signIn, signOut, test } from "./fixtures";

/** Admin layout, Pitch Owners list, password reset, and Create Pitch Owner (#127). */

test("an Admin manages Pitch Owners, resets a temporary password, and the new owner hits change-password", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.admin);

  // /admin redirects to /admin/pitch-owners inside the Admin layout.
  await openPath(page, "/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Pitch Owners" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/admin/pitch-owners");

  await expectSignedInAs(page, accounts.admin.name);
  const mainNav = page.getByRole("navigation", { name: "Main navigation" });
  await expect(mainNav.getByRole("link", { name: "Pitch Owners" })).toHaveAttribute("aria-current", "page");
  await expect(mainNav.getByRole("link", { name: "Disputes" })).toBeVisible();

  // Seeded Pitch Owner appears in the list.
  await expect(page.getByText(accounts.pitchOwner.email)).toBeVisible();

  // Navigate to Create Pitch Owner and verify validation before creating.
  await page.getByRole("link", { name: "Create Pitch Owner" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Create Pitch Owner" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Pitch Owners" })).toBeVisible();

  await page.getByRole("button", { name: "Create Pitch Owner" }).click();
  await expect(page.getByText("Fix 2 things to create this Pitch Owner")).toBeVisible();

  const email = `e2e.admin.${Date.now()}@footconnect.local`;
  const displayName = "Samir Bensaid";
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Display name", { exact: true }).fill(displayName);
  await page.getByRole("button", { name: "Create Pitch Owner" }).click();

  // One-time temporary password reveal and Copy button.
  await expect(page.getByRole("heading", { name: `${displayName} has an account` })).toBeVisible();
  const createdPassword = (await page.getByLabel("Temporary password", { exact: true }).innerText()).trim();
  expect(createdPassword.length).toBeGreaterThanOrEqual(8);
  await expect(page.getByRole("status")).toContainText("Shown once. Copy it now and pass it to the owner by phone or WhatsApp.");

  await page.getByRole("button", { name: "Copy password" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();

  // Creating again with the same email surfaces the 409 conflict copy.
  await page.getByRole("button", { name: "Create another Pitch Owner" }).click();
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByLabel("Display name", { exact: true }).fill("Duplicate Owner");
  await page.getByRole("button", { name: "Create Pitch Owner" }).click();
  await expect(page.getByText("An account already uses this email, so no Pitch Owner was created.")).toBeVisible();

  // Returning to the list shows the newly created Pitch Owner immediately.
  await page.getByRole("navigation", { name: "Breadcrumb" }).getByRole("link", { name: "Pitch Owners" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pitch Owners" })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();

  // Inline confirmation before resetting a Pitch Owner's temporary password.
  await page.getByRole("button", { name: `New temporary password for ${displayName}` }).click();
  await expect(page.getByText(`This signs ${displayName} out everywhere and replaces their password.`)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("button", { name: `New temporary password for ${displayName}` })).toBeVisible();

  await page.getByRole("button", { name: `New temporary password for ${displayName}` }).click();
  await page.getByRole("button", { name: "Issue password" }).click();

  await expect(page.getByRole("heading", { name: `New temporary password for ${displayName}` })).toBeVisible();
  const resetPassword = (await page.getByLabel("Temporary password", { exact: true }).innerText()).trim();
  expect(resetPassword.length).toBeGreaterThanOrEqual(8);

  await page.getByRole("button", { name: "Back to Pitch Owners" }).click();
  await expect(page.getByText(email)).toBeVisible();

  // Sign out from the account menu and sign in as the new Pitch Owner with the temporary password.
  await signOut(page, accounts.admin.name);
  await expect(page.getByRole("heading", { level: 1, name: "Sign In" })).toBeVisible();

  await signIn(page, email, resetPassword);
  await expect(page.getByRole("heading", { level: 1, name: "Choose a new password" })).toBeVisible();
});

test("an Admin inspects Booking Outcome Disputes and resolves the seeded Match Result Dispute (#128)", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.admin);

  const mainNav = page.getByRole("navigation", { name: "Main navigation" });
  await mainNav.getByRole("link", { name: "DISPUTES" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "BOOKING OUTCOME DISPUTE QUEUE" })).toBeVisible();
  await expect(mainNav.getByRole("link", { name: "DISPUTES" })).toHaveAttribute("aria-current", "page");

  // Reliability legend and empty open queue on Booking Outcome Disputes.
  await expect(page.getByLabel("Reliability adjudication legend")).toContainText("+4 quarter-points");
  await expect(page.getByText("Dispute Queue Clear")).toBeVisible();

  // Switch to Match Result Disputes; the sidebar DISPUTES item remains active on both routes.
  await page.getByRole("navigation", { name: "Dispute queues" }).getByRole("link", { name: "Match Result Disputes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "MATCH RESULT DISPUTE QUEUE" })).toBeVisible();
  await expect(mainNav.getByRole("link", { name: "DISPUTES" })).toHaveAttribute("aria-current", "page");

  // Seeded open match result dispute: Casbah United vs Kouba Stars with three different submissions.
  await expect(page.getByRole("heading", { level: 3, name: "Casbah United vs Kouba Stars" })).toBeVisible();
  const submissions = page.getByRole("list", { name: "Recorded score submissions" });
  await expect(submissions.getByRole("button", { name: "Use This Score" })).toHaveCount(3);
  await submissions.getByRole("button", { name: "Use This Score" }).first().click();

  await expect(page.getByRole("button", { name: "RESOLVE AS 3 - 2 (ADMIN_RESOLVED)" })).toBeVisible();

  // Validation error preserves the entered score; then resolving records ADMIN_RESOLVED.
  await page.getByRole("button", { name: "RESOLVE AS 3 - 2 (ADMIN_RESOLVED)" }).click();
  await expect(page.getByText("Resolution reason is required (1-500 characters).")).toBeVisible();
  await expect(page.getByLabel("Casbah United score")).toHaveValue("3");
  await expect(page.getByLabel("Kouba Stars score")).toHaveValue("2");

  const reason = "Verified 3-2 score with pitch official and camera footage.";
  await page.getByLabel("Reason for the resolution").fill(reason);
  await expect(page.getByText(`${reason.length} / 500`)).toBeVisible();

  await page.getByRole("button", { name: "RESOLVE AS 3 - 2 (ADMIN_RESOLVED)" }).click();
  await expect(page.getByRole("status")).toContainText("Dispute resolved with official score 3 - 2 (ADMIN_RESOLVED).");
  await expect(page.getByText("NO MATCH DISPUTES IN QUEUE")).toBeVisible();

  // Switching filter to ALL DISPUTES reveals the resolved audit card.
  await page.getByRole("button", { name: "ALL DISPUTES" }).click();
  await expect(page.getByText("DISPUTE OFFICIALLY RESOLVED (ADMIN_RESOLVED)")).toBeVisible();
  await expect(page.getByText(`"${reason}"`)).toBeVisible();
  await expect(page.getByText("3 - 2").first()).toBeVisible();
});

test("an Admin sees the Admin section and the Admin Role in the account menu", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.admin);
  await openAccountMenu(page, accounts.admin.name);
  await expect(page.getByRole("menu")).toContainText("Admin");
  await page.keyboard.press("Escape");

  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: "DISPUTES" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "BOOKING OUTCOME DISPUTE QUEUE" })).toBeVisible();
  await expect(nav.getByRole("link", { name: "DISPUTES" })).toHaveAttribute("aria-current", "page");
});

test("an Admin reaches the Admin area", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.admin);

  await page.getByRole("link", { name: "PITCH OWNERS" }).click();
  await expect(page.getByRole("heading", { name: "Pitch Owners" })).toBeVisible();

  // The Admin area opens on Pitch Owners.
  await openPath(page, "/admin");
  await expect(page.getByRole("heading", { name: "Pitch Owners" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/admin/pitch-owners");
});

test("an Admin page opens at its top", async ({ dashboard }) => {
  const page = await dashboard.as(accounts.admin);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: "Pitch Owners" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pitch Owners" })).toBeVisible();

  const main = page.locator("#main-content");
  const scrolled = await main.evaluate((element) => {
    const filler = document.createElement("div");
    filler.style.cssText = "height: 2000px; flex-shrink: 0";
    element.append(filler);
    element.scrollTop = 300;
    return element.scrollTop;
  });
  expect(scrolled).toBe(300);

  await nav.getByRole("link", { name: "Disputes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /dispute queue/i })).toBeVisible();
  expect(await main.evaluate((element) => element.scrollTop)).toBe(0);
});
