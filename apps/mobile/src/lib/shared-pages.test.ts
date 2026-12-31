import { describe, expect, it } from "vitest";
import { SHARED_PAGES } from "./shared-pages";

describe("SHARED_PAGES", () => {
  it("lists the pages every tab's stack registers", () => {
    for (const page of [
      "UpcomingMatches",
      "MatchDetail",
      "ChallengeDetail",
      "TeamDetail",
      "Leaderboard",
      "ChoosePitch",
      "ChooseGameOption",
      "ChooseSlot",
      "BookingReview",
      "OutcomeReview",
    ]) {
      expect(SHARED_PAGES).toContain(page);
    }
  });

  it("holds the pages Home links to, so they open in Home's stack", () => {
    for (const page of ["TeamCard", "RecommendedOpponents", "LookingForMatchEditor", "CreateTeam", "Invitations"]) {
      expect(SHARED_PAGES).toContain(page);
    }
  });

  it("holds the Lineup's pick sheet, which the Team tab and the Team page both open", () => {
    expect(SHARED_PAGES).toContain("LineupPick");
  });

  it("holds the ladder, which Profile and every tab's Leaderboard open", () => {
    expect(SHARED_PAGES).toContain("DivisionLadder");
  });

  it("holds the sheets that open by themselves, over whichever tab is in front", () => {
    expect(SHARED_PAGES).toContain("WhereYouPlay");
    expect(SHARED_PAGES).toContain("PushOffer");
  });

  it("holds Join a Team, which a Team link opens over whichever tab is in front", () => {
    expect(SHARED_PAGES).toContain("JoinTeam");
  });

  it("holds a tournament, which Play and every Team page open, and its Ask to enter sheet", () => {
    expect(SHARED_PAGES).toContain("Tournament");
    expect(SHARED_PAGES).toContain("EnterTournament");
  });

  it("holds a proposal, which the Inbox opens too, and every page a Host reaches from it", () => {
    for (const page of ["TournamentProposal", "HostTournament", "HostPitch", "OpenEntries", "EditTournament", "TournamentReason"]) {
      expect(SHARED_PAGES).toContain(page);
    }
  });

  it("holds each page once", () => {
    expect(new Set(SHARED_PAGES).size).toBe(SHARED_PAGES.length);
  });

  it("leaves out the tab roots and Notifications", () => {
    for (const page of ["Home", "PlayHome", "TeamsList", "Profile", "Notifications"]) {
      expect(SHARED_PAGES).not.toContain(page);
    }
  });
});
