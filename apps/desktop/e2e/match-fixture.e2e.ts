import { accounts, expect, openPath, signIn, test, testApi } from "./fixtures";

/**
 * Match fixture (#126): the played match from the seed (state 6, Atlas Hydra FC v Ben Aknoun Tigers
 * at Hydra Arena) with the Pitch Owner's own score already in. The owner can only submit once a
 * match has ended, and the seed's other matches have not (the API refuses earlier), so the submit
 * form itself can't be driven from seed data without moving the clock.
 */

test("a Pitch Owner opens a played match's fixture and sees the score they submitted", async ({ desktop }) => {
  const { page } = await desktop.launch();
  await signIn(page, accounts.pitchOwner.email);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  const [matchId] = await testApi.ownerMatchIdsWithTeam(accounts.pitchOwner.email, "Ben Aknoun Tigers");
  await openPath(page, `/matches/${matchId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Match Fixture" })).toBeVisible();

  const fixture = page.getByRole("region", { name: "Fixture" });
  await expect(fixture.getByRole("heading", { level: 2 })).toHaveText(["ATLAS HYDRA FC", "BEN AKNOUN TIGERS"]);
  await expect(fixture).toContainText("Hydra Arena");

  const result = page.getByRole("region", { name: "Match result" });
  await expect(result.getByText("✓ Your submitted score")).toBeVisible();
  await expect(result).toContainText("Pitch Owner (Hydra Arena)");
  await expect(result.getByText("2 - 1")).toBeVisible();
  await expect(result.getByText("1 / 3")).toBeVisible();
  // Waiting on the two Captains: the owner has no form to fill in again.
  await expect(result.getByRole("button", { name: "CONFIRM & SUBMIT SCORE" })).toHaveCount(0);

  await expect(page.getByRole("region", { name: "Team lineups" })).toBeVisible();
});
