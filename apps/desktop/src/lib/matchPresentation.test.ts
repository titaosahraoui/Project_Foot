import { describe, expect, it } from "vitest";
import { buildShareSummary, isForbiddenError, matchResultPollInterval } from "./matchPresentation";

const match = {
  homeTeam: { name: "Alger FC" },
  awayTeam: { name: "Kouba United" },
  algiersDateLabel: "Sun, Aug 23, 2026",
  algiersTimeRangeLabel: "18:00 – 19:00",
  pitch: { name: "Pitch A", city: "Algiers", address: "12 Rue Didouche" },
  format: "FIVE_A_SIDE",
  priceAmountMinor: 400000,
  paymentStatus: "UNPAID",
  status: "SCHEDULED",
};

describe("buildShareSummary", () => {
  it("is nine lines with the fixture facts", () => {
    const lines = buildShareSummary(match).split("\n");
    expect(lines).toHaveLength(9);
    expect(lines[1]).toBe("🏆 Alger FC vs Kouba United");
    expect(lines[2]).toBe("📅 Date: Sun, Aug 23, 2026");
    expect(lines[3]).toBe("⏰ Kickoff: 18:00 – 19:00 (Africa/Algiers, UTC+1)");
    expect(lines[4]).toBe("🏟 Pitch: Pitch A (Algiers)");
    expect(lines[5]).toBe("📍 Address: 12 Rue Didouche");
    expect(lines[6]).toBe("📐 Format: FIVE A SIDE");
    expect(lines[7]).toBe("💰 Pitch Fee: 4,000 DZD (UNPAID)");
    expect(lines[8]).toBe("⚡ Status: SCHEDULED");
  });
  it("falls back to the city when the Pitch has no address", () => {
    expect(buildShareSummary({ ...match, pitch: { ...match.pitch, address: null } }).split("\n")[5]).toBe("📍 Address: Algiers");
  });
});

describe("matchResultPollInterval", () => {
  it("does not poll before the first answer", () => {
    expect(matchResultPollInterval(undefined)).toBe(false);
  });
  it("polls every 10 s while consensus is pending", () => {
    expect(matchResultPollInterval({ status: "CONSENSUS_PENDING", result: null })).toBe(10_000);
  });
  it("polls while the majority window is open", () => {
    expect(matchResultPollInterval({ status: "VERIFIED", result: {}, consensusWindow: { status: "OPEN" } })).toBe(10_000);
  });
  it("polls while there is no result and the match is not disputed or cancelled", () => {
    expect(matchResultPollInterval({ status: "AWAITING_RESULTS", result: null })).toBe(10_000);
    expect(matchResultPollInterval({ status: "DISPUTED", result: null })).toBe(false);
    expect(matchResultPollInterval({ status: "CANCELLED", result: null })).toBe(false);
  });
  it("stops once a result is verified", () => {
    expect(matchResultPollInterval({ status: "VERIFIED", result: {} })).toBe(false);
  });
});

describe("isForbiddenError", () => {
  it("recognises a 403 status or a forbidden/permission message", () => {
    expect(isForbiddenError(Object.assign(new Error("x"), { status: 403 }))).toBe(true);
    expect(isForbiddenError(new Error("Forbidden"))).toBe(true);
    expect(isForbiddenError(new Error("No permission"))).toBe(true);
    expect(isForbiddenError(new Error("Not found"))).toBe(false);
    expect(isForbiddenError(null)).toBe(false);
  });
});
