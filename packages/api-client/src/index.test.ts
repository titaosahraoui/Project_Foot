import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "./index";

describe("ApiClient - Bookings methods", () => {
  const dummyBooking = {
    id: "99999999-9999-4999-8999-999999999999",
    pitchId: "11111111-1111-4111-8111-111111111111",
    challengeId: "22222222-2222-4222-8222-222222222222",
    organizerUserId: "33333333-3333-4333-8333-333333333333",
    challengerTeamId: "44444444-4444-4444-8444-444444444444",
    opponentTeamId: "55555555-5555-4555-8555-555555555555",
    startAt: "2026-10-15T18:00:00.000Z",
    endAt: "2026-10-15T19:30:00.000Z",
    priceAmountMinor: 500000,
    currency: "DZD",
    status: "PENDING_OWNER_CONFIRMATION",
    paymentStatus: "UNPAID",
    ownerResponseDeadline: "2026-10-15T16:00:00.000Z",
    confirmedAt: null,
    declinedAt: null,
    cancelledAt: null,
    expiresAt: null,
    createdAt: "2026-10-14T10:00:00.000Z",
    updatedAt: "2026-10-14T10:00:00.000Z",
  };

  it("createBooking sends POST with Idempotency-Key and body", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify(dummyBooking),
      } as Response;
    });

    const client = createApiClient({
      baseUrl: "https://api.test",
      surface: "mobile",
      getToken: () => "test-token",
    });

    const res = await client.createBooking(
      {
        challengeId: dummyBooking.challengeId,
        pitchId: dummyBooking.pitchId,
        startAt: dummyBooking.startAt,
        endAt: dummyBooking.endAt,
      },
      "idem-key-123",
    );

    expect(capturedUrl).toBe("https://api.test/api/v1/bookings");
    expect(capturedInit?.method).toBe("POST");
    const headers = capturedInit?.headers as Headers;
    expect(headers.get("Idempotency-Key")).toBe("idem-key-123");
    expect(headers.get("Authorization")).toBe("Bearer test-token");
    expect(res.id).toBe(dummyBooking.id);
  });

  it("getMyBookings sends GET with query parameters", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ items: [], page: 1, pageSize: 5, total: 0 }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.getMyBookings({ page: 2, pageSize: 5, status: "CONFIRMED" });

    expect(capturedUrl).toContain("/api/v1/bookings/mine?page=2&pageSize=5&status=CONFIRMED");
  });

  it("getOwnerBookings sends GET with query parameters", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ items: [], page: 1, pageSize: 10, total: 0 }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.getOwnerBookings({ page: 1, pageSize: 10 });

    expect(capturedUrl).toContain("/api/v1/bookings/owner?page=1&pageSize=10");

    await client.getOwnerBookings({
      from: "2026-11-01T00:00:00.000Z",
      to: "2026-11-15T00:00:00.000Z",
    });
    expect(capturedUrl).toContain("from=2026-11-01T00%3A00%3A00.000Z");
    expect(capturedUrl).toContain("to=2026-11-15T00%3A00%3A00.000Z");
  });

  it("getBooking sends GET with ID", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ ...dummyBooking, pitch: { name: "Pitch 1" } }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.getBooking("test-id-123");

    expect(capturedUrl).toBe("https://api.test/api/v1/bookings/test-id-123");
  });

  it("confirmBooking sends POST with Idempotency-Key", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify({ ...dummyBooking, status: "CONFIRMED" }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.confirmBooking("b-123", "conf-key");

    expect(capturedUrl).toBe("https://api.test/api/v1/bookings/b-123/confirm");
    expect(capturedInit?.method).toBe("POST");
    const headers = capturedInit?.headers as Headers;
    expect(headers.get("Idempotency-Key")).toBe("conf-key");
  });

  it("declineBooking sends POST with Idempotency-Key", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify({ ...dummyBooking, status: "DECLINED" }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.declineBooking("b-123", "dec-key", { reason: "Slot unavailable" });

    expect(capturedUrl).toBe("https://api.test/api/v1/bookings/b-123/decline");
    expect(capturedInit?.method).toBe("POST");
    const headers = capturedInit?.headers as Headers;
    expect(headers.get("Idempotency-Key")).toBe("dec-key");
  });

  it("cancelBooking sends POST with reason and optional key", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify({ ...dummyBooking, status: "CANCELLED_BY_TEAM" }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.cancelBooking("b-123", { reason: "Emergency" }, "cancel-key");

    expect(capturedUrl).toBe("https://api.test/api/v1/bookings/b-123/cancel");
    expect(capturedInit?.method).toBe("POST");
    const headers = capturedInit?.headers as Headers;
    expect(headers.get("Idempotency-Key")).toBe("cancel-key");
  });

  it("updateBookingPaymentStatus sends PATCH with paymentStatus", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify({ ...dummyBooking, paymentStatus: "PAID_AT_VENUE" }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "desktop" });
    const res = await client.updateBookingPaymentStatus("b-123", { paymentStatus: "PAID_AT_VENUE" });

    expect(capturedUrl).toBe("https://api.test/api/v1/bookings/b-123/payment");
    expect(capturedInit?.method).toBe("PATCH");
    expect(JSON.parse(String(capturedInit?.body))).toEqual({ paymentStatus: "PAID_AT_VENUE" });
    expect(res.paymentStatus).toBe("PAID_AT_VENUE");
  });

  it("Direct Booking methods call the owner's endpoints, and adding one carries its key", async () => {
    const calls: string[] = [];
    let headers: HeadersInit | undefined;
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      calls.push(`${init?.method ?? "GET"} ${String(url).replace("https://api.test/api/v1/bookings/owner/direct", "")}`);
      headers ??= init?.headers;
      return { ok: true, text: async () => "{}" } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "desktop" });
    const from = "2027-01-01T00:00:00.000Z";
    await client.createDirectBooking(
      { pitchId: "p-1", startAt: from, gameOptionId: "o-1", customerName: "Karim" },
      "key-1",
    );
    await client.getDirectBookings({ from, to: from, pitchId: "p-1", status: "BOOKED" });
    await client.getDirectBooking("d-1");
    await client.updateDirectBooking("d-1", { customerName: "Walid" });
    await client.cancelDirectBooking("d-1");
    await client.markDirectBookingDidNotCome("d-1");
    await client.updateDirectBookingPayment("d-1", { paymentStatus: "WAIVED" });

    expect(new Headers(headers).get("Idempotency-Key")).toBe("key-1");
    const day = encodeURIComponent(from);
    expect(calls).toEqual([
      "POST ",
      `GET ?status=BOOKED&pitchId=p-1&from=${day}&to=${day}`,
      "GET /d-1",
      "PATCH /d-1",
      "POST /d-1/cancel",
      "POST /d-1/did-not-come",
      "PATCH /d-1/payment",
    ]);
  });

  it("Weekly Booking methods call the owner's endpoints, and saving ones carry their key", async () => {
    const calls: string[] = [];
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      const key = new Headers(init?.headers).get("Idempotency-Key");
      const path = String(url).replace("https://api.test/api/v1/bookings/owner/weekly", "");
      calls.push([init?.method ?? "GET", path, key].filter((part) => part !== null).join(" "));
      return { ok: true, text: async () => "{}" } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "desktop" });
    const endDay = "2027-06-22";
    const first = { pitchId: "p-1", startAt: "2027-01-05T19:00:00.000Z", gameOptionId: "o-1", customerName: "Karim" };
    await client.checkWeeklyBooking({ first, endDay });
    await client.createWeeklyBooking({ first, endDay }, "key-1");
    await client.getEndingWeeklyBookings();
    await client.getWeeklyBooking("w-1");
    await client.updateWeeklyBooking("w-1", { fromDirectBookingId: "d-1", customerName: "Walid" });
    await client.checkExtendWeeklyBooking("w-1", { endDay });
    await client.extendWeeklyBooking("w-1", { endDay }, "key-2");
    await client.stopWeeklyBooking("w-1", "key-3");

    expect(calls).toEqual([
      "POST /check",
      "POST  key-1",
      "GET /ending",
      "GET /w-1",
      "PATCH /w-1",
      "POST /w-1/extend/check",
      "POST /w-1/extend key-2",
      "POST /w-1/stop key-3",
    ]);
  });

  it("Tournament proposal methods call the Host's and the Pitch Owner's endpoints, and saving ones carry their key", async () => {
    const calls: string[] = [];
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      const key = new Headers(init?.headers).get("Idempotency-Key");
      const path = String(url).replace("https://api.test/api/v1/tournaments", "");
      calls.push([init?.method ?? "GET", path, key].filter((part) => part !== null).join(" "));
      return { ok: true, text: async () => "{}" } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    const respondBy = "2027-01-05T19:00:00.000Z";
    await client.getTournamentHosting();
    await client.proposeTournament(
      {
        teamId: "team-1",
        pitchId: "p-1",
        name: "Bab El Oued Cup",
        format: "FIVE_A_SIDE",
        places: 8,
        firstDay: "2027-02-01",
        lastDay: "2027-02-14",
        weekdays: [4, 5, 6],
      },
      "key-1",
    );
    await client.getTournamentProposal("t-1");
    await client.confirmTournamentOffer(
      "t-1",
      { respondBy, entryFeeAmountMinor: 0, prize: "A cup", closesAt: "2027-01-20T19:00:00.000Z" },
      "key-2",
    );
    await client.refuseTournamentProposal("t-1", { respondBy }, "key-3");
    await client.listTournamentProposals();
    await client.declineTournamentProposal("t-1", { reason: "Closed" }, "key-4");
    await client.offerTournament("t-1", { durationMinutes: 60, priceAmountMinor: 0, matches: [] }, "key-5");
    await client.withdrawTournamentOffer("t-1", "key-6");

    expect(calls).toEqual([
      "GET /hosting",
      "POST /proposals key-1",
      "GET /proposals/t-1",
      "POST /proposals/t-1/confirm key-2",
      "POST /proposals/t-1/refuse key-3",
      "GET /proposals",
      "POST /proposals/t-1/decline key-4",
      "POST /proposals/t-1/offer key-5",
      "POST /proposals/t-1/withdraw-offer key-6",
    ]);
  });

  it("Tournament methods call the Host's and the Player's endpoints, and saving ones carry their key", async () => {
    const calls: string[] = [];
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      const key = new Headers(init?.headers).get("Idempotency-Key");
      const path = String(url).replace("https://api.test/api/v1/tournaments", "");
      calls.push([init?.method ?? "GET", path, key].filter((part) => part !== null).join(" "));
      return { ok: true, text: async () => "{}" } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "desktop" });
    const terms = { places: 8, durationMinutes: 60, closesAt: "2027-01-05T19:00:00.000Z" } as const;
    await client.proposeTournamentSchedule({
      ...terms,
      pitchIds: ["p-1"],
      days: ["2027-01-10"],
      startMinute: 1080,
      endMinute: 1380,
    });
    await client.checkTournamentSchedule({ ...terms, matches: [] });
    await client.publishTournament(
      { ...terms, matches: [], name: "Winter Cup", format: "FIVE_A_SIDE", entryFeeAmountMinor: 0, prize: "A cup" },
      "key-1",
    );
    await client.listHostedTournaments();
    await client.getTournament("t-1");
    await client.cancelTournament("t-1", { reason: "Flooded" }, "key-2");
    await client.updateTournament("t-1", { note: "Bring bibs" });
    await client.drawTournament("t-1", "key-3");
    await client.enterTournamentScore("t-1", "m-1", { homeScore: 2, awayScore: 1 }, "key-8");
    await client.reportTournamentNoShow("t-1", "m-1", { teamIds: ["team-1"] }, "key-9");
    await client.moveTournamentMatch(
      "t-1",
      "m-1",
      { pitchId: "p-1", startAt: "2027-01-12T19:00:00.000Z", reason: "Flooded" },
      "key-10",
    );
    await client.listTournamentEntries("t-1");
    await client.acceptTournamentEntry("t-1", "e-1", "key-4");
    await client.declineTournamentEntry("t-1", "e-1", "key-5");
    await client.removeTournamentEntry("t-1", "e-1", { reason: "Never paid" }, "key-11");
    await client.updateEntryFeePayment("t-1", "e-1", { paymentStatus: "WAIVED" });
    await client.updateTournamentPricePayment("t-1", { paymentStatus: "PAID_AT_VENUE" });
    await client.listPlayerTournaments();
    await client.getPlayerTournament("t-1");
    await client.listTournamentsWon("team-1");
    await client.checkTournamentEntry("t-1", "team-1");
    await client.askToEnterTournament("t-1", "team-1", "key-6");
    await client.withdrawTournamentEntry("t-1", "e-1", { status: "OPEN" }, "key-7");

    expect(calls).toEqual([
      "POST /schedule",
      "POST /schedule/check",
      "POST  key-1",
      "GET /hosted",
      "GET /t-1",
      "POST /t-1/cancel key-2",
      "PATCH /t-1",
      "POST /t-1/draw key-3",
      "POST /t-1/matches/m-1/score key-8",
      "POST /t-1/matches/m-1/no-show key-9",
      "POST /t-1/matches/m-1/move key-10",
      "GET /t-1/entries",
      "POST /t-1/entries/e-1/accept key-4",
      "POST /t-1/entries/e-1/decline key-5",
      "POST /t-1/entries/e-1/remove key-11",
      "PATCH /t-1/entries/e-1/payment",
      "PATCH /t-1/price/payment",
      "GET ",
      "GET /t-1/player-view",
      "GET /won?teamId=team-1",
      "GET /t-1/entries/check?teamId=team-1",
      "POST /t-1/entries key-6",
      "POST /t-1/entries/e-1/withdraw key-7",
    ]);
  });

  it("Insights methods ask for a period, for one Pitch or all, page by page for the Bookings", async () => {
    const calls: string[] = [];
    global.fetch = vi.fn().mockImplementation(async (url) => {
      calls.push(String(url).replace("https://api.test/api/v1/bookings/owner/insights", ""));
      return { ok: true, text: async () => "{}" } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "desktop" });
    const month = { startDay: "2027-01-01", endDay: "2027-01-31" };
    await client.getInsights(month);
    await client.getInsights({ ...month, pitchId: "p-1" });
    await client.getInsightsBookings({ ...month, page: 2, pageSize: 100 });
    await client.getInsightsBookings({ ...month, unpaid: true });

    expect(calls).toEqual([
      "?startDay=2027-01-01&endDay=2027-01-31",
      "?startDay=2027-01-01&endDay=2027-01-31&pitchId=p-1",
      "/bookings?startDay=2027-01-01&endDay=2027-01-31&page=2&pageSize=100",
      "/bookings?startDay=2027-01-01&endDay=2027-01-31&unpaid=true",
    ]);
  });
});

describe("ApiClient - Matches methods", () => {
  it("getMyMatches sends GET with query parameters", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ items: [], page: 1, pageSize: 10, total: 0 }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.getMyMatches({ state: "upcoming", page: 1, pageSize: 10 });

    expect(capturedUrl).toBe("https://api.test/api/v1/matches/mine?page=1&pageSize=10&state=upcoming");
  });

  it("getOwnerMatches sends GET with query parameters including pitchId", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ items: [], page: 1, pageSize: 5, total: 0 }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.getOwnerMatches({ state: "past", pitchId: "p-456", page: 2, pageSize: 5 });

    expect(capturedUrl).toBe("https://api.test/api/v1/matches/owner?page=2&pageSize=5&state=past&pitchId=p-456");
  });

  it("getMatch sends GET with match id", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ id: "m-123" }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    const res = await client.getMatch("m-123");

    expect(capturedUrl).toBe("https://api.test/api/v1/matches/m-123");
    expect(res.id).toBe("m-123");
  });

  it("getMatchByBooking sends GET with booking id", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ id: "m-123", bookingId: "b-789" }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    const res = await client.getMatchByBooking("b-789");

    expect(capturedUrl).toBe("https://api.test/api/v1/matches/by-booking/b-789");
    expect(res.id).toBe("m-123");
  });

  it("getMatchLineups sends GET to /api/v1/matches/:id/lineups", async () => {
    let capturedUrl = "";

    global.fetch = vi.fn().mockImplementation(async (url) => {
      capturedUrl = String(url);
      return {
        ok: true,
        text: async () => JSON.stringify({ matchId: "m-123", lineups: [] }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    const res = await client.getMatchLineups("m-123");

    expect(capturedUrl).toBe("https://api.test/api/v1/matches/m-123/lineups");
    expect(res.matchId).toBe("m-123");
  });

  it("manages a Team link, and sends a Team code in the body, never in the URL", async () => {
    const calls: [url: string, init?: RequestInit][] = [];
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      calls.push([String(url), init]);
      return { ok: true, text: async () => "null" } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    expect(await client.getTeamLink("t-456")).toBeNull();
    await client.createTeamLink("t-456");
    await client.resetTeamLink("t-456");
    await client.lookUpTeamCode("K7M4QX9P");
    await client.joinTeam("K7M4QX9P");

    expect(calls.map(([url, init]) => [init?.method ?? "GET", url.replace("https://api.test/api/v1", ""), init?.body])).toEqual([
      ["GET", "/teams/t-456/link", undefined],
      ["POST", "/teams/t-456/link", undefined],
      ["POST", "/teams/t-456/link/reset", undefined],
      ["POST", "/teams/links/lookup", '{"code":"K7M4QX9P"}'],
      ["POST", "/teams/links/join", '{"code":"K7M4QX9P"}'],
    ]);
  });

  it("reads and sets Replies at /api/v1/matches/:id/replies/:teamId", async () => {
    const calls: [url: string, init?: RequestInit][] = [];
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      calls.push([String(url), init]);
      return { ok: true, text: async () => JSON.stringify({ matchId: "m-123" }) } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    await client.getMatchReplies("m-123", "t-456");
    await client.setMatchReply("m-123", "t-456", "u-1", { answer: "OUT" });

    expect(calls[0]![0]).toBe("https://api.test/api/v1/matches/m-123/replies/t-456");
    expect(calls[1]![0]).toBe("https://api.test/api/v1/matches/m-123/replies/t-456/u-1");
    expect(calls[1]![1]).toMatchObject({ method: "PUT", body: '{"answer":"OUT"}' });
  });

  it("putMatchLineup sends PUT to /api/v1/matches/:id/lineups/:teamId", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify({ id: "snap-1", version: 1 }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    const res = await client.putMatchLineup("m-123", "t-456", {
      formationCode: "1-2-1",
      slots: [{ userId: "u-1", positionCode: "GK", sortOrder: 0 }],
    });

    expect(capturedUrl).toBe("https://api.test/api/v1/matches/m-123/lineups/t-456");
    expect(capturedInit?.method).toBe("PUT");
    expect(res.version).toBe(1);
  });

  it("replaceMatchLineup sends PUT to /api/v1/matches/:id/lineups/:teamId?replace=true", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify({ id: "snap-2", version: 2 }),
      } as Response;
    });

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });
    const res = await client.replaceMatchLineup("m-123", "t-456", {
      formationCode: "1-2-1",
      slots: [{ userId: "u-1", positionCode: "GK", sortOrder: 0 }],
      reason: "Tactical change",
    });

    expect(capturedUrl).toBe("https://api.test/api/v1/matches/m-123/lineups/t-456?replace=true");
    expect(capturedInit?.method).toBe("PUT");
    const parsedBody = JSON.parse(String(capturedInit?.body));
    expect(parsedBody.replace).toBe(true);
    expect(parsedBody.reason).toBe("Tactical change");
    expect(res.version).toBe(2);
  });

  describe("Match Result Consensus & Verification (Milestone 11)", () => {
    it("submitMatchResult sends POST with Idempotency-Key and body", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      global.fetch = vi.fn().mockImplementation(async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return {
          ok: true,
          text: async () => JSON.stringify({ matchId: "m-100", hasViewerSubmitted: true }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.submitMatchResult(
        "m-100",
        { homeScore: 3, awayScore: 2 },
        "idem-submit-123",
      );

      expect(capturedUrl).toBe("https://api.test/api/v1/matches/m-100/results");
      expect(capturedInit?.method).toBe("POST");
      const headers = new Headers(capturedInit?.headers);
      expect(headers.get("Idempotency-Key")).toBe("idem-submit-123");
      expect(headers.get("X-Idempotency-Key")).toBe("idem-submit-123");
      const parsedBody = JSON.parse(String(capturedInit?.body));
      expect(parsedBody.homeScore).toBe(3);
      expect(parsedBody.awayScore).toBe(2);
      expect(res.matchId).toBe("m-100");
    });

    it("getMatchResultStatus sends GET to /api/v1/matches/:id/results", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      global.fetch = vi.fn().mockImplementation(async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return {
          ok: true,
          text: async () => JSON.stringify({ matchId: "m-100", status: "SCHEDULED" }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getMatchResultStatus("m-100");

      expect(capturedUrl).toBe("https://api.test/api/v1/matches/m-100/results");
      expect(res.matchId).toBe("m-100");
    });

    it("disputeMatchResult sends POST to /api/v1/matches/:id/results/dispute", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      global.fetch = vi.fn().mockImplementation(async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return {
          ok: true,
          text: async () => JSON.stringify({ id: "disp-1", reason: "Score incorrect" }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.disputeMatchResult("m-100", {
        reason: "Score incorrect",
      });

      expect(capturedUrl).toBe("https://api.test/api/v1/matches/m-100/results/dispute");
      expect(capturedInit?.method).toBe("POST");
      const parsedBody = JSON.parse(String(capturedInit?.body));
      expect(parsedBody.reason).toBe("Score incorrect");
      expect(res.id).toBe("disp-1");
    });

    it("getAdminMatchResultDisputes sends GET with optional status query", async () => {
      let capturedUrl = "";

      global.fetch = vi.fn().mockImplementation(async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          text: async () => JSON.stringify([{ id: "disp-1", status: "OPEN" }]),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getAdminMatchResultDisputes("OPEN");

      expect(capturedUrl).toBe("https://api.test/api/v1/admin/match-result-disputes?status=OPEN");
      expect(res.length).toBe(1);
    });

    it("resolveAdminMatchResultDispute sends POST to /api/v1/admin/match-result-disputes/:id/resolve", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      global.fetch = vi.fn().mockImplementation(async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return {
          ok: true,
          text: async () => JSON.stringify({ id: "disp-1", status: "RESOLVED" }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.resolveAdminMatchResultDispute("disp-1", {
        homeScore: 3,
        awayScore: 2,
        reason: "Admin verified CCTV",
      });

      expect(capturedUrl).toBe("https://api.test/api/v1/admin/match-result-disputes/disp-1/resolve");
      expect(capturedInit?.method).toBe("POST");
      const parsedBody = JSON.parse(String(capturedInit?.body));
      expect(parsedBody.homeScore).toBe(3);
      expect(parsedBody.awayScore).toBe(2);
      expect(parsedBody.reason).toBe("Admin verified CCTV");
      expect(res.status).toBe("RESOLVED");
    });
  });

  describe("ApiClient - Ratings and Leaderboard methods", () => {
    it("getTeamRating sends GET to /api/v1/ratings/teams/:teamId", async () => {
      let capturedUrl = "";

      global.fetch = vi.fn().mockImplementation(async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              teamId: "team-123",
              rating: 1250,
              matchesPlayed: 8,
              wins: 6,
              draws: 1,
              losses: 1,
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getTeamRating("team-123");

      expect(capturedUrl).toBe("https://api.test/api/v1/ratings/teams/team-123");
      expect(res.teamId).toBe("team-123");
      expect(res.rating).toBe(1250);
      expect(res.matchesPlayed).toBe(8);
    });

    it("reads the waiting Promotion, and marks seen the match number it was given", async () => {
      const calls: [url: string, method: string, body: unknown][] = [];
      global.fetch = vi.fn().mockImplementation(async (url, init) => {
        calls.push([String(url), init?.method ?? "GET", init?.body ? JSON.parse(init.body) : undefined]);
        return {
          ok: true,
          text: async () => JSON.stringify({ matchNumber: 7, seenMatches: 5, promotion: null }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const { matchNumber } = await client.getMyPromotion();
      await client.markMyMatchesSeen(matchNumber);

      expect(calls).toEqual([
        ["https://api.test/api/v1/ratings/me/promotion", "GET", undefined],
        ["https://api.test/api/v1/ratings/me/seen", "POST", { matchNumber: 7 }],
      ]);
    });

    it("getTeamRatingHistory sends GET with pagination query", async () => {
      let capturedUrl = "";

      global.fetch = vi.fn().mockImplementation(async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              items: [],
              total: 0,
              page: 2,
              pageSize: 10,
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getTeamRatingHistory("team-123", { page: 2, pageSize: 10 });

      expect(capturedUrl).toBe("https://api.test/api/v1/ratings/teams/team-123/history?page=2&pageSize=10");
      expect(res.page).toBe(2);
      expect(res.pageSize).toBe(10);
    });

    it("getLeaderboard sends GET with area, page, and pageSize queries", async () => {
      let capturedUrl = "";

      global.fetch = vi.fn().mockImplementation(async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              items: [],
              total: 0,
              page: 1,
              pageSize: 20,
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getLeaderboard({ area: "algiers", page: 1, pageSize: 20 });

      expect(capturedUrl).toBe("https://api.test/api/v1/ratings/leaderboard?area=algiers&page=1&pageSize=20");
      expect(res.total).toBe(0);
    });

    it("keeps the phone's push address in the body, never in a URL", async () => {
      const calls: { url: string; method?: string; body: unknown }[] = [];
      globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
        calls.push({ url: url.toString(), method: init?.method, body: JSON.parse(String(init?.body)) });
        return { ok: true, status: 204, json: async () => undefined, text: async () => "" } as Response;
      });
      const client = createApiClient({ baseUrl: "https://api.test" });
      const token = "ExponentPushToken[abc]";
      await client.registerPushDevice({ token, platform: "ios" });
      await client.removePushDevice(token);
      await client.updatePushSwitches({ results: false });
      await client.logout("refresh", token);
      expect(calls).toEqual([
        { url: "https://api.test/api/v1/notifications/push/devices", method: "POST", body: { token, platform: "ios" } },
        { url: "https://api.test/api/v1/notifications/push/devices/remove", method: "POST", body: { token } },
        { url: "https://api.test/api/v1/notifications/push/settings", method: "PATCH", body: { results: false } },
        { url: "https://api.test/api/v1/auth/logout", method: "POST", body: { refreshToken: "refresh", pushToken: token } },
      ]);
    });

    // Milestone 13: Notifications
    it("getNotifications sends GET with unread, page, and pageSize queries and preserves chronological order", async () => {
      let capturedUrl = "";

      const mockItems = [
        {
          id: "notif-2",
          recipientUserId: "user-456",
          type: "MATCH_REMINDER",
          title: "Later Notification",
          body: "Body 2",
          eventKey: "key-2",
          readAt: null,
          createdAt: "2026-10-25T01:10:00.000Z",
        },
        {
          id: "notif-1",
          recipientUserId: "user-456",
          type: "CHALLENGE_RECEIVED",
          title: "Earlier Notification",
          body: "Body 1",
          eventKey: "key-1",
          readAt: null,
          createdAt: "2026-10-25T01:00:00.000Z",
        },
      ];

      global.fetch = vi.fn().mockImplementation(async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              items: mockItems,
              total: 2,
              page: 1,
              pageSize: 15,
              unreadCount: 2,
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getNotifications({ unread: true, page: 1, pageSize: 15 });

      expect(capturedUrl).toBe("https://api.test/api/v1/notifications?unread=true&page=1&pageSize=15");
      expect(res.unreadCount).toBe(2);
      expect(res.items).toHaveLength(2);
      expect(res.items[0]!.id).toBe("notif-2");
      expect(res.items[1]!.id).toBe("notif-1");
    });

    it("getNotifications supports pagination queries", async () => {
      let capturedUrl = "";

      global.fetch = vi.fn().mockImplementation(async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              items: [],
              total: 25,
              page: 3,
              pageSize: 10,
              unreadCount: 12,
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getNotifications({ page: 3, pageSize: 10 });

      expect(capturedUrl).toBe("https://api.test/api/v1/notifications?page=3&pageSize=10");
      expect(res.page).toBe(3);
      expect(res.pageSize).toBe(10);
      expect(res.total).toBe(25);
    });

    it("markNotificationRead throws ApiError when ownership check fails with 403 Forbidden", async () => {
      global.fetch = vi.fn().mockImplementation(async () => {
        return {
          ok: false,
          status: 403,
          text: async () =>
            JSON.stringify({
              code: "FORBIDDEN",
              message: "Forbidden: you can only update your own notifications",
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      await expect(client.markNotificationRead("notif-alien")).rejects.toMatchObject({
        status: 403,
        message: "Forbidden: you can only update your own notifications",
      });
    });

    it("handles repeated event idempotency by returning the existing notification", async () => {
      const existingNotif = {
        id: "notif-orig",
        recipientUserId: "user-456",
        type: "CHALLENGE_RECEIVED",
        title: "Original Challenge Title",
        body: "Original body",
        eventKey: "challenge:chal-123:created",
        readAt: null,
        createdAt: "2026-10-25T00:30:00.000Z",
      };

      global.fetch = vi.fn().mockImplementation(async () => {
        return {
          ok: true,
          text: async () => JSON.stringify(existingNotif),
        } as Response;
      });

      // Calling single read on existing returns it
      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.markNotificationRead("notif-orig");
      expect(res.id).toBe("notif-orig");
      expect(res.title).toBe("Original Challenge Title");
      expect(res.eventKey).toBe("challenge:chal-123:created");
    });

    it("markNotificationRead sends POST to /api/v1/notifications/:id/read", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      global.fetch = vi.fn().mockImplementation(async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              id: "notif-123",
              recipientUserId: "user-456",
              readAt: new Date().toISOString(),
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.markNotificationRead("notif-123");

      expect(capturedUrl).toBe("https://api.test/api/v1/notifications/notif-123/read");
      expect(capturedInit?.method).toBe("POST");
      expect(res.id).toBe("notif-123");
    });

    it("markAllNotificationsRead sends POST to /api/v1/notifications/read-all", async () => {
      let capturedUrl = "";
      let capturedInit: RequestInit | undefined;

      global.fetch = vi.fn().mockImplementation(async (url, init) => {
        capturedUrl = String(url);
        capturedInit = init;
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              updatedCount: 3,
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.markAllNotificationsRead();

      expect(capturedUrl).toBe("https://api.test/api/v1/notifications/read-all");
      expect(capturedInit?.method).toBe("POST");
      expect(res.updatedCount).toBe(3);
    });

    it("getOwnerActions sends GET to /api/v1/bookings/owner/actions (M13-T06)", async () => {
      let capturedUrl = "";

      global.fetch = vi.fn().mockImplementation(async (url) => {
        capturedUrl = String(url);
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              pendingBookings: [],
              outcomeReportsDue: [],
              scoreSubmissionsDue: [],
              activeDisputes: [],
              counts: {
                pendingBookings: 0,
                outcomeReportsDue: 0,
                scoreSubmissionsDue: 0,
                activeDisputes: 0,
                total: 0,
              },
            }),
        } as Response;
      });

      const client = createApiClient({ baseUrl: "https://api.test" });
      const res = await client.getOwnerActions();

      expect(capturedUrl).toBe("https://api.test/api/v1/bookings/owner/actions");
      expect(res.counts.total).toBe(0);
    });
  });
});

describe("ApiClient - password and Pitch Owner accounts", () => {
  it("changePassword posts the current and new passwords to the change-password endpoint", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            id: "a3e71937-c162-4b16-a6c1-46272efd45f4",
            email: "owner@arena.dz",
            displayName: "Nadia Owner",
            roles: ["PITCH_OWNER"],
            mustChangePassword: false,
            skillLevel: null,
            position: null,
            lat: null,
            lng: null,
            bio: null,
            avatarUrl: null,
            createdAt: "2026-11-04T10:00:00.000Z",
          }),
      } as Response;
    });

    const client = createApiClient({
      baseUrl: "https://api.test",
      surface: "desktop",
      getToken: () => "test-token",
    });
    const user = await client.changePassword({
      currentPassword: "TempPass2026",
      newPassword: "my-own-secret",
    });

    expect(capturedUrl).toBe("https://api.test/api/v1/auth/change-password");
    expect(capturedInit?.method).toBe("POST");
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      currentPassword: "TempPass2026",
      newPassword: "my-own-secret",
    });
    expect(user.mustChangePassword).toBe(false);
  });

  it("createPitchOwner posts the email and display name to the Admin endpoint", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;

    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            pitchOwner: {
              id: "a3e71937-c162-4b16-a6c1-46272efd45f4",
              email: "owner@arena.dz",
              displayName: "Nadia Owner",
              createdAt: "2026-11-04T10:00:00.000Z",
              mustChangePassword: true,
            },
            temporaryPassword: "Tk7mQ2vRbNcX",
          }),
      } as Response;
    });

    const client = createApiClient({
      baseUrl: "https://api.test",
      surface: "desktop",
      getToken: () => "admin-token",
    });
    const created = await client.createPitchOwner({
      email: "owner@arena.dz",
      displayName: "Nadia Owner",
    });

    expect(capturedUrl).toBe("https://api.test/api/v1/admin/pitch-owners");
    expect(capturedInit?.method).toBe("POST");
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      email: "owner@arena.dz",
      displayName: "Nadia Owner",
    });
    expect(created.temporaryPassword).toBe("Tk7mQ2vRbNcX");
  });
  it("listPitchOwners reads the Admin endpoint", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () => JSON.stringify({ pitchOwners: [] }),
      } as Response;
    });

    const client = createApiClient({
      baseUrl: "https://api.test",
      surface: "desktop",
      getToken: () => "admin-token",
    });
    const list = await client.listPitchOwners();

    expect(capturedUrl).toBe("https://api.test/api/v1/admin/pitch-owners");
    expect(capturedInit?.method ?? "GET").toBe("GET");
    expect(list.pitchOwners).toEqual([]);
  });

  it("resetPitchOwnerPassword posts to the owner's reset endpoint", async () => {
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    global.fetch = vi.fn().mockImplementation(async (url, init) => {
      capturedUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            pitchOwner: {
              id: "owner-1",
              email: "owner@arena.dz",
              displayName: "Nadia Owner",
              createdAt: "2026-11-04T10:00:00.000Z",
              mustChangePassword: true,
            },
            temporaryPassword: "Zr8nPq4wTbYc",
          }),
      } as Response;
    });

    const client = createApiClient({
      baseUrl: "https://api.test",
      surface: "desktop",
      getToken: () => "admin-token",
    });
    const reset = await client.resetPitchOwnerPassword("owner-1");

    expect(capturedUrl).toBe("https://api.test/api/v1/admin/pitch-owners/owner-1/reset-password");
    expect(capturedInit?.method).toBe("POST");
    expect(reset.temporaryPassword).toBe("Zr8nPq4wTbYc");
  });
});

describe("ApiClient - Cities", () => {
  it("getOpenCities reads which cities are open", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => JSON.stringify({ openCities: ["ALGIERS"] }),
    } as Response);
    global.fetch = fetchMock;

    const client = createApiClient({ baseUrl: "https://api.test", surface: "mobile" });

    expect(await client.getOpenCities()).toEqual({ openCities: ["ALGIERS"] });
    expect(String(fetchMock.mock.calls[0]![0])).toBe("https://api.test/api/v1/cities");
  });
});
