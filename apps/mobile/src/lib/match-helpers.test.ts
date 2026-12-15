import { describe, expect, it } from "vitest";
import type { MatchSummary } from "@footconnect/shared";
import {
  formatMatchShareText,
  getMatchStatusMeta,
  getPitchFullAddress,
} from "./match-helpers";

describe("match-helpers", () => {
  const dummyMatch: MatchSummary = {
    id: "m-1234",
    bookingId: "b-5678",
    homeTeamId: "ht-1",
    awayTeamId: "at-1",
    homeCaptainId: "hc-1",
    awayCaptainId: "ac-1",
    pitchOwnerId: "po-1",
    startAt: "2026-10-25T20:00:00.000Z",
    endAt: "2026-10-25T21:00:00.000Z",
    format: "FIVE_A_SIDE",
    status: "SCHEDULED",
    createdAt: "2026-10-20T10:00:00.000Z",
    updatedAt: "2026-10-20T10:00:00.000Z",
    homeTeam: {
      id: "ht-1",
      name: "El Khelij FC",
      elo: 1350,
      logoUrl: null,
    },
    awayTeam: {
      id: "at-1",
      name: "Hydra Lions",
      elo: 1320,
      logoUrl: null,
    },
    pitch: {
      id: "p-1",
      name: "Arena Hub",
      address: "123 Rue de la Liberté",
      city: "Dely Ibrahim",
      surface: "ARTIFICIAL_TURF",
      format: "FIVE_A_SIDE",
      latitude: 36.75,
      longitude: 3.05,
    },
    homeCaptain: {
      id: "hc-1",
      displayName: "Riyad Captain",
    },
    awayCaptain: {
      id: "ac-1",
      displayName: "Ismail Captain",
    },
    algiersDateLabel: "Sun, Oct 25, 2026",
    algiersTimeRangeLabel: "21:00 – 22:00",
    algiersKickoffLabel: "21:00",
    priceAmountMinor: 400000,
    currency: "DZD",
    paymentStatus: "UNPAID",
  };

  it("formats calendar and share-friendly text with venue and timing details", () => {
    const text = formatMatchShareText(dummyMatch);
    expect(text).toContain("FOOTCONNECT FIXTURE");
    expect(text).toContain("El Khelij FC vs Hydra Lions");
    expect(text).toContain("Sun, Oct 25, 2026");
    expect(text).toContain("21:00 – 22:00");
    expect(text).toContain("Arena Hub");
    expect(text).toContain("123 Rue de la Liberté, Dely Ibrahim");
    expect(text).toContain("FIVE A SIDE");
    expect(text).toContain("4,000 DZD");
    expect(text).toContain("UNPAID");
  });

  it("formats pitch address correctly", () => {
    expect(getPitchFullAddress(dummyMatch.pitch)).toBe(
      "Arena Hub, 123 Rue de la Liberté, Dely Ibrahim",
    );

    expect(
      getPitchFullAddress({
        name: "Stade Hydra",
        address: null,
        city: "Hydra",
      }),
    ).toBe("Stade Hydra, Hydra");
  });

  it("returns proper status meta for scheduled, cancelled, and no-show states", () => {
    const scheduled = getMatchStatusMeta("SCHEDULED");
    expect(scheduled.label).toBe("CONFIRMED FIXTURE");
    expect(scheduled.isCancelled).toBe(false);
    expect(scheduled.isNoShow).toBe(false);

    const cancelled = getMatchStatusMeta("CANCELLED");
    expect(cancelled.label).toBe("CANCELLED");
    expect(cancelled.isCancelled).toBe(true);

    const noShow = getMatchStatusMeta("NO_SHOW");
    expect(noShow.label).toBe("NO SHOW");
    expect(noShow.isNoShow).toBe(true);
  });
});
