import type { MatchReply, MatchSummary, MatchTeamReplies, ViewerMatchReplies } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import {
  byReply,
  keepOutWords,
  playersOut,
  replyCountsWords,
  shortWords,
  startingDraft,
  takesReplies,
  teamRepliesAfter,
  viewerRepliesAfter,
  whosComing,
  type ReplyChange,
} from "./match-replies";

const ATLAS = "atlas";
const CASBAH = "casbah";
const CAPTAIN = "amine";
const YACINE = "yacine";
const KARIM = "karim";
const AT = "2026-12-12T10:00:00.000Z";

const reply = (answer: "IN" | "OUT", setByCaptain = false): MatchReply => ({ answer, setByCaptain, updatedAt: AT });
const change = (over: Partial<ReplyChange> = {}): ReplyChange => ({
  teamId: ATLAS,
  userId: YACINE,
  actorId: YACINE,
  answer: "IN",
  at: AT,
  ...over,
});

const beforeKickOff = new Date("2026-12-12T17:59:59.000Z");
const kickOff = new Date("2026-12-12T18:00:00.000Z");
const nobody: ViewerMatchReplies = { teamId: ATLAS, reply: null, counts: { in: 0, out: 0, noReply: 3 } };
const someOut: ViewerMatchReplies = { teamId: ATLAS, reply: null, counts: { in: 0, out: 1, noReply: 2 } };

function match(status: MatchSummary["status"], viewerReplies?: ViewerMatchReplies[]) {
  return { status, startAt: "2026-12-12T18:00:00.000Z", ...(viewerReplies ? { viewerReplies } : {}) };
}

describe("takesReplies", () => {
  it("takes Replies until kick-off, and never for a cancelled match", () => {
    expect(takesReplies(match("SCHEDULED"), beforeKickOff)).toBe(true);
    expect(takesReplies(match("SCHEDULED"), kickOff)).toBe(false);
    expect(takesReplies(match("CANCELLED"), beforeKickOff)).toBe(false);
  });
});

describe("whosComing", () => {
  it("shows nothing against an API without Replies", () => {
    expect(whosComing(match("SCHEDULED"), beforeKickOff)).toEqual([]);
  });

  it("shows the viewer's Team before kick-off, even when nobody has answered", () => {
    expect(whosComing(match("SCHEDULED", [nobody]), beforeKickOff)).toEqual([nobody]);
  });

  it("after kick-off shows only a Team that used Replies", () => {
    expect(whosComing(match("SCHEDULED", [nobody]), kickOff)).toEqual([]);
    expect(whosComing(match("VERIFIED", [someOut]), kickOff)).toEqual([someOut]);
  });

  it("is gone from a match that wasn't played", () => {
    expect(whosComing(match("CANCELLED", [someOut]), beforeKickOff)).toEqual([]);
    expect(whosComing(match("NO_SHOW", [someOut]), kickOff)).toEqual([]);
  });
});

describe("viewerRepliesAfter", () => {
  it("shows the last of the Player's answers still being saved", () => {
    const after = viewerRepliesAfter([{ ...nobody, reply: reply("OUT", true) }], [change(), change({ answer: "OUT" })], YACINE);
    expect(after[0]!.reply).toEqual(reply("OUT"));
  });

  it("leaves the Player's answer alone when it is a teammate's that is being saved", () => {
    expect(viewerRepliesAfter([nobody], [change({ userId: KARIM })], YACINE)).toEqual([nobody]);
  });

  it("makes a Player in both Teams Out of the other one when they say In", () => {
    const both = [{ ...nobody, reply: reply("IN") }, { ...nobody, teamId: CASBAH }];
    const answers = (changes: ReplyChange[]) => viewerRepliesAfter(both, changes, YACINE).map((r) => r.reply?.answer ?? null);
    expect(answers([change({ teamId: CASBAH })])).toEqual(["OUT", "IN"]);
    expect(answers([change({ teamId: CASBAH, answer: "OUT" })])).toEqual(["IN", "OUT"]);
  });
});

describe("teamRepliesAfter", () => {
  const player = (userId: string, saved: MatchReply | null) => ({ userId, displayName: userId, avatarUrl: null, reply: saved });
  const team: MatchTeamReplies = {
    matchId: "match",
    teamId: ATLAS,
    counts: { in: 1, out: 0, noReply: 2 },
    players: [player(CAPTAIN, reply("IN")), player(YACINE, null), player(KARIM, null)],
  };

  it("moves each Player the Captain answers for, and the counts with them", () => {
    const after = teamRepliesAfter(team, [
      change({ actorId: CAPTAIN, answer: "OUT" }),
      change({ actorId: CAPTAIN, userId: KARIM }),
    ]);
    expect(after.counts).toEqual({ in: 2, out: 1, noReply: 0 });
    expect(after.players.map((p) => p.reply)).toEqual([reply("IN"), reply("OUT", true), reply("IN", true)]);
  });
});

describe("the match's Lineup", () => {
  const SOFIANE = "sofiane";
  const squad = [YACINE, KARIM, CAPTAIN, SOFIANE].map((userId) => ({ userId, displayName: userId }));
  const replies = new Map([
    [YACINE, "OUT" as const],
    [KARIM, null],
    [CAPTAIN, "IN" as const],
  ]);
  const lineup = [
    { positionCode: "GK", userId: CAPTAIN },
    { positionCode: "CM", userId: KARIM },
    { positionCode: "ST", userId: YACINE },
  ];

  it("lists Players who are In first and Out last, otherwise in the Team's order", () => {
    // Sofiane joined the Team after its Replies were read.
    expect(byReply(squad, replies).map((p) => p.userId)).toEqual([CAPTAIN, KARIM, SOFIANE, YACINE]);
  });

  it("starts with the position of a Player who is Out empty, and keeps one with no Reply", () => {
    expect([...startingDraft(lineup, squad, replies)]).toEqual([["GK", CAPTAIN], ["CM", KARIM]]);
  });

  it("starts without a Player who has left the Team", () => {
    expect([...startingDraft([{ positionCode: "LB", userId: "gone" }, ...lineup], squad, replies).keys()]).toEqual(["GK", "CM"]);
  });

  it("starts as saved against an API without Replies", () => {
    expect([...startingDraft(lineup, squad, null).keys()]).toEqual(["GK", "CM", "ST"]);
    expect(byReply(squad, null)).toEqual(squad);
  });

  it("finds the Players who are Out only among those chosen", () => {
    expect(playersOut(new Map([["ST", YACINE], ["GK", CAPTAIN]]), squad, replies)).toEqual([squad[0]]);
    expect(playersOut(new Map([["GK", CAPTAIN]]), squad, replies)).toEqual([]);
  });
});

describe("words", () => {
  it("says who is Out before keeping them", () => {
    expect(keepOutWords(["Yacine B."])).toBe("Yacine B. said Out");
    expect(keepOutWords(["Yacine B.", "Karim T."])).toBe("Yacine B. and Karim T. said Out");
    expect(keepOutWords(["Yacine B.", "Karim T.", "Walid H."])).toBe("Yacine B., Karim T. and Walid H. said Out");
  });

  it("counts the Team's Replies", () => {
    expect(replyCountsWords({ in: 5, out: 1, noReply: 2 })).toBe("5 in · 1 out · 2 no reply");
  });

  it("says how many Players the Format still needs", () => {
    expect(shortWords(4, "FIVE_A_SIDE")).toBe("One short for 5v5");
    expect(shortWords(0, "ELEVEN_A_SIDE")).toBe("Eleven short for 11v11");
    expect(shortWords(5, "FIVE_A_SIDE")).toBeNull();
    expect(shortWords(6, "FIVE_A_SIDE")).toBeNull();
  });
});
