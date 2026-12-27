import { describe, expect, it } from "vitest";
import {
  checkChallengeMessage,
  checkWindow,
  dayChoices,
  searchStartWords,
  timeChoices,
  windowCities,
  windowDefaults,
  type WindowValues,
} from "./matchmaking-forms";

const now = new Date("2026-12-11T20:00:00Z");

describe("checkWindow", () => {
  const values: WindowValues = {
    teamId: "3f6c1e52-8d4b-4a7e-9c21-5b0d7e4a9f13",
    format: "FIVE_A_SIDE",
    day: "2026-12-17",
    time: "19:00",
    durationMinutes: 120,
    city: "ORAN",
    radiusKm: 15,
    eloTolerance: 150,
    message: "",
  };
  const ctx = { now };

  it("accepts a window and converts Algiers time to UTC", () => {
    expect(checkWindow(values, ctx)).toMatchObject({
      ok: true,
      input: { startAt: "2026-12-17T18:00:00.000Z", endAt: "2026-12-17T20:00:00.000Z" },
    });
  });

  it("asks for a time at least 6 h ahead", () => {
    expect(checkWindow({ ...values, day: "2026-12-12", time: "01:00" }, ctx)).toEqual({
      ok: false,
      problems: [{ field: "time", message: "Choose a time at least 6 h from now." }],
    });
  });

  it("says when the time has passed", () => {
    expect(checkWindow({ ...values, day: "2026-12-11", time: "20:00" }, ctx)).toEqual({
      ok: false,
      problems: [{ field: "time", message: "Choose a time that hasn't passed." }],
    });
  });

  it("keeps the radius, the Strength range and the message in range", () => {
    expect(checkWindow({ ...values, radiusKm: 60, eloTolerance: 20, message: "x".repeat(281) }, ctx)).toEqual({
      ok: false,
      problems: [
        { field: "radiusKm", message: "Choose between 1 and 50 km." },
        { field: "eloTolerance", message: "Choose between 50 and 500." },
        { field: "message", message: "Use 280 characters or fewer." },
      ],
    });
  });

  it("keeps an unchanged start when editing, even within 6 h", () => {
    const existing = { startAt: "2026-12-12T00:00:00.000Z", city: "ORAN" as const, message: null }; // Sat 01:00 in Algiers, 4 h from now
    expect(checkWindow({ ...values, day: "2026-12-12", time: "01:00" }, ctx, existing)).toMatchObject({
      ok: true,
      input: { startAt: "2026-12-12T00:00:00.000Z", endAt: "2026-12-12T02:00:00.000Z" },
    });
    expect(checkWindow({ ...values, day: "2026-12-12", time: "02:00" }, ctx, existing)).toEqual({
      ok: false,
      problems: [{ field: "time", message: "Choose a time at least 6 h from now." }],
    });
  });

  it("asks for a day and a time when either is missing", () => {
    expect(checkWindow({ ...values, time: "" }, ctx)).toEqual({
      ok: false,
      problems: [{ field: "time", message: "Choose a day and a time." }],
    });
  });

  it("sends an edit's message only when it changed, so a form left open can't bring erased text back", () => {
    const existing = { startAt: "2026-12-17T18:00:00.000Z", city: "ORAN" as const, message: "Call me" };
    const input = (message: string) => {
      const edit = checkWindow({ ...values, message }, ctx, existing);
      return edit.ok && edit.input;
    };
    expect(input("Call me")).toBeTruthy();
    expect(input("Call me")).not.toHaveProperty("message");
    expect(input("Call us")).toHaveProperty("message", "Call us");
    expect(input("")).toHaveProperty("message", null);
  });

  it("sends an edit without the Team", () => {
    const edit = checkWindow(values, ctx, { startAt: "2026-12-17T18:00:00.000Z", city: "ORAN", message: null });
    expect(edit.ok && "teamId" in edit.input).toBe(false);
  });

  it("sends the city, never a position, and on an edit only when it changed", () => {
    const created = checkWindow(values, ctx);
    expect(created).toMatchObject({ ok: true, input: { city: "ORAN", radiusKm: 15 } });
    expect(created.ok && "origin" in created.input).toBe(false);

    const startAt = "2026-12-17T18:00:00.000Z";
    const same = checkWindow(values, ctx, { startAt, city: "ORAN", message: null });
    expect(same.ok && "city" in same.input).toBe(false);
    expect(checkWindow(values, ctx, { startAt, city: "ALGIERS", message: null })).toMatchObject({ ok: true, input: { city: "ORAN" } });
  });
});

describe("a window's city", () => {
  it("is the Team's or one of the Captain's own, once each, the Team's first", () => {
    const openCities = ["ALGIERS", "BLIDA", "ORAN"] as const;
    expect(windowCities({ teamCity: "ORAN", playerCities: ["ALGIERS", "ORAN"], openCities })).toEqual(["ORAN", "ALGIERS"]);
    expect(windowCities({ teamCity: "BLIDA", playerCities: [], openCities })).toEqual(["BLIDA"]);
  });

  it("leaves out a city that isn't open, unless there is no other", () => {
    expect(windowCities({ teamCity: "ORAN", playerCities: ["ALGIERS"], openCities: ["ALGIERS"] })).toEqual(["ALGIERS"]);
    expect(windowCities({ teamCity: "ORAN", playerCities: [], openCities: ["ALGIERS"] })).toEqual(["ORAN"]);
  });

  it("is Algiers with an API from before cities", () => {
    expect(windowCities({ teamCity: undefined, playerCities: undefined, openCities: undefined })).toEqual(["ALGIERS"]);
  });

  it("says where the search starts, never as a coordinate", () => {
    const hydra = { lat: 36.74, lng: 3.04 };
    expect(searchStartWords("ALGIERS", hydra)).toBe("The search starts from your location.");
    expect(searchStartWords("ORAN", hydra)).toBe("The search starts from the centre of Oran.");
    expect(searchStartWords("ALGIERS", null)).toBe("The search starts from the centre of Algiers.");
  });
});

describe("checkChallengeMessage", () => {
  it("leaves an empty message out of the challenge", () => {
    expect(checkChallengeMessage("  ")).toEqual({ ok: true, input: {} });
  });

  it("trims a message and keeps it to 280 characters", () => {
    expect(checkChallengeMessage(" See you there ")).toEqual({ ok: true, input: { message: "See you there" } });
    expect(checkChallengeMessage("x".repeat(281))).toEqual({
      ok: false,
      problems: [{ field: "message", message: "Use 280 characters or fewer." }],
    });
  });
});

describe("New window's choices", () => {
  it("offers fourteen days from today, named as the app names days", () => {
    const days = dayChoices(now);
    expect(days).toHaveLength(14);
    expect(days.slice(0, 3)).toEqual([
      { value: "2026-12-11", label: "Today" },
      { value: "2026-12-12", label: "Tomorrow" },
      { value: "2026-12-13", label: "Sun 13 Dec" },
    ]);
  });

  it("follows the Algiers day after midnight there", () => {
    expect(dayChoices(new Date("2026-12-11T23:30:00Z"))[0]).toEqual({ value: "2026-12-12", label: "Today" });
  });

  it("offers every half hour of the day", () => {
    const times = timeChoices();
    expect(times).toHaveLength(48);
    expect(times[0]).toEqual({ value: "00:00", label: "00:00" });
    expect(times[39]).toEqual({ value: "19:30", label: "19:30" });
  });

  it("starts a new window on the first whole hour at least 7 h away", () => {
    expect(windowDefaults(now)).toEqual({ day: "2026-12-12", time: "04:00" });
    expect(windowDefaults(new Date("2026-12-11T09:00:00Z"))).toEqual({ day: "2026-12-11", time: "17:00" });
  });
});
