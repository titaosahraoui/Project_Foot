import { describe, expect, it } from "vitest";
import { getProfileCompleteness } from "./profile-completeness";

const full = {
  displayName: "Amine",
  position: "MID",
  skillLevel: "ADVANCED",
  bio: "Left foot",
  lat: 36.75,
  lng: 3.05,
} as const;

describe("getProfileCompleteness", () => {
  it("is complete and not blocked when every field is set", () => {
    const c = getProfileCompleteness(full);
    expect(c).toMatchObject({ missing: [], isComplete: true, matchmakingBlocked: false, percent: 100 });
  });

  it("names every missing field", () => {
    const c = getProfileCompleteness({ ...full, position: null, skillLevel: null, bio: "  " });
    expect(c.missing).toEqual(["position", "skill level", "bio"]);
    expect(c.isComplete).toBe(false);
    expect(c.matchmakingBlocked).toBe(false);
  });

  it("blocks matchmaking when there is no location, and says why", () => {
    const c = getProfileCompleteness({ ...full, lat: null, lng: null });
    expect(c.missing).toEqual(["location"]);
    expect(c.matchmakingBlocked).toBe(true);
    expect(c.message).toMatch(/location is needed for matchmaking/i);
  });

  it("treats a half-set location as missing", () => {
    expect(getProfileCompleteness({ ...full, lat: 36.7, lng: null }).matchmakingBlocked).toBe(true);
  });

  it("computes the percentage over the four tracked fields", () => {
    const c = getProfileCompleteness({ ...full, position: null, skillLevel: null });
    expect(c.percent).toBe(50);
  });
});
