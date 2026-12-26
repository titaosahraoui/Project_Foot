import { accounts, expect, expectSignedInAs, openPath, signIn, signOut, test, testApi, testSession } from "./fixtures";

/** The session model of #110, end to end: Credential Manager, the route gates and the API. */

test("a Pitch Owner's session is stored at sign-in, survives a reload and is deleted at sign-out", async ({ dashboard }) => {
  const page = await dashboard.signedOut();
  await expect(page.getByText("Server online")).toBeVisible();
  expect(testSession.isStored()).toBe(false);

  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expectSignedInAs(page, accounts.pitchOwner.name);
  expect(testSession.isStored()).toBe(true);

  // A reload forgets everything in memory, so the session comes back from Credential Manager, as it does at launch.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expectSignedInAs(page, accounts.pitchOwner.name);

  // The Admin area sends a Pitch Owner home.
  await expect(page.getByRole("link", { name: "PITCH OWNERS" })).toHaveCount(0);
  await openPath(page, "/admin/pitch-owners");
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pitch Owners" })).toHaveCount(0);
  expect(new URL(page.url()).pathname).toBe("/");

  await signOut(page, accounts.pitchOwner.name);
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  expect(testSession.isStored()).toBe(false);
});

test("a Player is refused with the wrong-app message and nothing is stored", async ({ dashboard }) => {
  const page = await dashboard.signedOut();
  await signIn(page, accounts.player.email);

  await expect(
    page.getByText("This dashboard is for Pitch Owners and Admins. Players use the FootConnect mobile app."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sign In" })).toBeVisible();
  expect(testSession.isStored()).toBe(false);
});

test("an account with a temporary password must choose its own before anything else", async ({ dashboard }) => {
  const email = `e2e.owner.${Date.now()}@footconnect.local`;
  const temporaryPassword = await testApi.createPitchOwner(email, "Lina Hamidi");
  const page = await dashboard.signedOut();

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
