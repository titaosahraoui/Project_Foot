import { accounts, expect, expectSignedInAs, openPath, signIn, signOut, test, testApi, testSession } from "./fixtures";

/** The session model of #110, end to end: Credential Manager, the route gates and the API. */

test("a Pitch Owner signs in and the session is stored in Credential Manager", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  expect(testSession.isStored()).toBe(false);

  await signIn(page, accounts.pitchOwner.email);

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expectSignedInAs(page, accounts.pitchOwner.name);
  expect(testSession.isStored()).toBe(true);
});

test("the session survives an app restart", async ({ desktop }) => {
  const first = await desktop.launch();
  await signIn(first.page, accounts.pitchOwner.email);
  await expect(first.page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await first.quit();

  const { page } = await desktop.launch();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expectSignedInAs(page, accounts.pitchOwner.name);
  await expect(page.getByRole("heading", { name: "Sign In" })).toHaveCount(0);
});

test("a Pitch Owner is sent home from the Admin area", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("link", { name: "PITCH OWNERS" })).toHaveCount(0);

  await openPath(page, "/admin/pitch-owners");

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pitch Owners" })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/");
});

test("an Admin reaches the Admin area", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.admin.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await page.getByRole("link", { name: "PITCH OWNERS" }).click();
  await expect(page.getByRole("heading", { name: "Pitch Owners" })).toBeVisible();

  // The Admin area opens on Pitch Owners.
  await openPath(page, "/admin");
  await expect(page.getByRole("heading", { name: "Pitch Owners" })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe("/admin/pitch-owners");
});

test("a Player is refused with the wrong-app message and nothing is stored", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.player.email);

  await expect(
    page.getByText("This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  expect(testSession.isStored()).toBe(false);
});

test("an account with a temporary password must choose its own before anything else", async ({ desktop }) => {
  const email = `e2e.owner.${Date.now()}@footconnect.local`;
  const temporaryPassword = await testApi.createPitchOwner(email, "Lina Hamidi");
  const { page } = await desktop.launch();

  await signIn(page, email, temporaryPassword);
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  await expect(page.getByText("You signed in with a temporary password.")).toBeVisible();
  // Just signed in: the app remembers the temporary password, so it doesn't ask for it again.
  await expect(page.getByLabel("Temporary password", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "TODAY" })).toHaveCount(0);

  // A reload forgets it, so the field comes back.
  await openPath(page, "/");
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();

  await page.getByLabel("Temporary password", { exact: true }).fill(temporaryPassword);
  await page.getByLabel("New password", { exact: true }).fill("a-new-password-1");
  await page.getByLabel("Type it again").fill("a-new-password-1");
  await page.getByRole("button", { name: "Save and continue" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expectSignedInAs(page, "Lina Hamidi");
});

test("signing out deletes the stored session", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  expect(testSession.isStored()).toBe(true);

  await signOut(page, accounts.pitchOwner.name);

  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  expect(testSession.isStored()).toBe(false);
});
