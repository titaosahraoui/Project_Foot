import { describe, expect, it } from "vitest";
import { checkChallengeMessage, checkWindow, dayChoices, timeChoices, windowDefaults, type WindowValues } from "./matchmaking-forms";

const now = new Date("2026-12-11T20:00:00Z");

describe("checkWindow", () => {
  const values: WindowValues = {
    teamId: "3f6c1e52-8d4b-4a7e-9c21-5b0d7e4a9f13",
    format: "FIVE_A_SIDE",
    day: "2026-12-17",
    time: "19:00",
    durationMinutes: 120,
    radiusKm: 15,
    eloTolerance: 150,
    message: "",
  };
  const ctx = { origin: { lat: 36.75, lng: 3.06 }, now };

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
    const existing = { startAt: "2026-12-12T00:00:00.000Z" }; // Sat 01:00 in Algiers, 4 h from now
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

  it("sends an edit without the Team", () => {
    const edit = checkWindow(values, ctx, { startAt: "2026-12-17T18:00:00.000Z" });
    expect(edit.ok && "teamId" in edit.input).toBe(false);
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
