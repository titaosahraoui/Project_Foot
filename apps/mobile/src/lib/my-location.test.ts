import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { afterReturning, FIND_TIMEOUT_MS, findMyLocation, locationView, type Phone } from "./my-location";

const allowed = { granted: true, canAskAgain: true };
const refused = { granted: false, canAskAgain: true };
const refusedForGood = { granted: false, canAskAgain: false };

function phone(over: Partial<Phone> = {}) {
  return {
    servicesOn: vi.fn(async () => true),
    ask: vi.fn(async () => allowed),
    permission: vi.fn(async () => allowed),
    position: vi.fn(async () => ({ lat: 36.753812, lng: 3.058756 })),
    ...over,
  };
}

describe("findMyLocation", () => {
  it("finds the Player, and rounds before anything leaves the phone", async () => {
    expect(await findMyLocation(phone())).toEqual({ found: { lat: 36.75, lng: 3.06 } });
  });

  it("asks once per tap", async () => {
    const p = phone();
    await findMyLocation(p);
    expect(p.ask).toHaveBeenCalledTimes(1);
  });

  it("doesn't ask while Location Services are off", async () => {
    const p = phone({ servicesOn: async () => false });
    expect(await findMyLocation(p)).toEqual({ problem: "servicesOff" });
    expect(p.ask).not.toHaveBeenCalled();
  });

  it("tells a refusal from a refusal for good, and looks for no position", async () => {
    const p = phone({ ask: async () => refused });
    expect(await findMyLocation(p)).toEqual({ problem: "refused" });
    expect(await findMyLocation(phone({ ask: async () => refusedForGood }))).toEqual({ problem: "refusedForGood" });
    expect(p.position).not.toHaveBeenCalled();
  });

  it("says so when the phone fails", async () => {
    const fails = async () => {
      throw new Error("unavailable");
    };
    expect(await findMyLocation(phone({ position: fails }))).toEqual({ problem: "notFound" });
    expect(await findMyLocation(phone({ ask: fails }))).toEqual({ problem: "notFound" });
  });

  describe("with a phone that never answers", () => {
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it("gives up", async () => {
      const result = findMyLocation(phone({ position: () => new Promise(() => undefined) }));
      await vi.advanceTimersByTimeAsync(FIND_TIMEOUT_MS);
      expect(await result).toEqual({ problem: "notFound" });
    });

    it("gives the Player all the time they need to answer the prompt", async () => {
      const done = vi.fn();
      void findMyLocation(phone({ ask: () => new Promise(() => undefined) })).then(done);
      await vi.advanceTimersByTimeAsync(FIND_TIMEOUT_MS * 10);
      expect(done).not.toHaveBeenCalled();
    });
  });
});

describe("afterReturning", () => {
  it("offers the button again once location is allowed in settings", async () => {
    expect(await afterReturning("refusedForGood", phone())).toBe("idle");
  });

  it("offers it when settings say to ask next time", async () => {
    expect(await afterReturning("refusedForGood", phone({ permission: async () => refused }))).toBe("idle");
  });

  it("keeps the explanation while nothing has changed", async () => {
    expect(await afterReturning("refusedForGood", phone({ permission: async () => refusedForGood }))).toBe("refusedForGood");
    expect(await afterReturning("servicesOff", phone({ servicesOn: async () => false }))).toBe("servicesOff");
  });

  it("notices Location Services coming back on", async () => {
    expect(await afterReturning("servicesOff", phone())).toBe("idle");
  });

  it("never asks, and keeps the state when the phone fails", async () => {
    const p = phone({
      permission: async () => {
        throw new Error("unavailable");
      },
    });
    expect(await afterReturning("refusedForGood", p)).toBe("refusedForGood");
    expect(p.ask).not.toHaveBeenCalled();
  });

  it.each(["idle", "finding", "refused", "notFound"] as const)("leaves %s alone", async (status) => {
    expect(await afterReturning(status, phone())).toBe(status);
  });
});

describe("locationView", () => {
  const off = { status: "idle", on: false, unsaved: false, away: false, cities: ["ALGIERS"] } as const;
  const on = { ...off, on: true } as const;

  it("offers Use my location", () => {
    expect(locationView(off)).toMatchObject({ title: "Find closer matches", action: "use", canRemove: false });
    expect(locationView(off).detail).toMatch(/^Optional\. /);
  });

  it("shows it is finding, with nothing to tap twice", () => {
    expect(locationView({ ...off, status: "finding" })).toMatchObject({ title: "Finding your location…", action: "use", busy: true });
  });

  it("offers Update and Remove when on", () => {
    expect(locationView(on)).toMatchObject({ title: "Location on", action: "update", canRemove: true });
  });

  it("says a new location still has to be saved", () => {
    expect(locationView({ ...on, unsaved: true })).toMatchObject({ title: "Location found" });
    expect(locationView({ ...on, unsaved: true }).detail).toContain("Save to keep it");
    expect(locationView({ ...off, unsaved: true })).toMatchObject({ title: "Location removed", action: "use" });
    expect(locationView({ ...off, unsaved: true }).detail).toContain("Save to finish");
  });

  it("says the city centre is used outside every chosen city", () => {
    expect(locationView({ ...on, away: true }).detail).toContain("You're outside Algiers, so searches start from the city centre.");
    expect(locationView({ ...on, away: true, cities: ["ALGIERS", "ORAN"] }).detail).toContain("You're outside Algiers and Oran");
    expect(locationView({ ...on, away: true, cities: ["ALGIERS", "BLIDA", "ORAN"] }).detail).toContain(
      "You're outside Algiers, Blida and Oran",
    );
  });

  it("says a refusal doesn't stop the Player", () => {
    const view = locationView({ ...off, status: "refused" });
    expect(view.action).toBe("use");
    expect(view.detail).toContain("carry on without it");
  });

  it("opens the phone's settings after a refusal for good", () => {
    expect(locationView({ ...off, status: "refusedForGood" })).toMatchObject({ action: "settings" });
  });

  it.each(["servicesOff", "notFound"] as const)("offers another try after %s", (status) => {
    expect(locationView({ ...off, status })).toMatchObject({ action: "retry" });
  });

  it.each(["refused", "refusedForGood", "servicesOff", "notFound"] as const)(
    "keeps a location the Player already has after %s",
    (status) => {
      const view = locationView({ ...on, status });
      expect(view.canRemove).toBe(true);
      expect(view.detail).toContain("The location you already have stays.");
    },
  );

  it("never claims that only the Player can see it", () => {
    for (const status of ["idle", "finding", "refused", "refusedForGood", "servicesOff", "notFound"] as const) {
      for (const state of [off, on]) expect(locationView({ ...state, status }).detail).not.toMatch(/only you|private|nobody/i);
    }
  });
});
