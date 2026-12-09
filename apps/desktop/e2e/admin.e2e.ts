import { accounts, expect, openPath, signIn, test } from "./fixtures";

/** Admin layout, Pitch Owners list, password reset, and Create Pitch Owner (#127). */

test("an Admin manages Pitch Owners, resets a temporary password, and the new owner hits change-password", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.admin.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  // /admin redirects to /admin/pitch-owners inside the Admin Center layout.
  await openPath(page, "/admin");
  await expect(page.getByRole("heading", { level: 1, name: "Pitch Owners" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/admin/pitch-owners");

  await expect(page.getByText("Admin Center")).toBeVisible();
  await expect(page.getByText(`Signed in as ${accounts.admin.name}`)).toContainText("ADMIN");
  const adminTabs = page.getByRole("navigation", { name: "Admin sections" });
  await expect(adminTabs.getByRole("link", { name: "PITCH OWNERS" })).toHaveAttribute("aria-current", "page");
  await expect(adminTabs.getByRole("link", { name: "DISPUTES" })).toBeVisible();

  // Seeded Pitch Owner appears in the list.
  await expect(page.getByText(accounts.pitchOwner.email)).toBeVisible();

  // Navigate to Create Pitch Owner and verify validation before creating.
  await page.getByRole("link", { name: "Create Pitch Owner" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Create Pitch Owner" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Breadcrumb" })).toContainText("Pitch Owners › Create");

  await page.getByRole("button", { name: "Create Pitch Owner" }).click();
  await expect(page.getByRole("alert")).toHaveText("Enter a valid email address and a display name.");

  const email = `e2e.admin.${Date.now()}@footconnect.local`;
  const displayName = "Samir Bensaid";
  await page.getByLabel("Email address *").fill(email);
  await page.getByLabel("Display name *").fill(displayName);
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
  await page.getByLabel("Email address *").fill(email);
  await page.getByLabel("Display name *").fill("Duplicate Owner");
  await page.getByRole("button", { name: "Create Pitch Owner" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "An account already uses this email, so no Pitch Owner was created.",
  );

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

  // Sign out via the Admin Center header and sign in as the new Pitch Owner with the temporary password.
  await page.getByRole("button", { name: "Sign Out" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sign In" })).toBeVisible();

  await signIn(page, email, resetPassword);
  await expect(page.getByRole("heading", { level: 1, name: "Choose a new password" })).toBeVisible();
});
