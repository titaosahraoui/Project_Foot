import { describe, expect, it } from "vitest";
import { checkProfile } from "./profile-form";

describe("checkProfile", () => {
  it("checks the profile", () => {
    expect(checkProfile({ displayName: "", bio: "" })).toEqual({
      ok: false,
      problems: [{ field: "displayName", message: "Enter your name." }],
    });
    expect(checkProfile({ displayName: "Yacine", bio: "x".repeat(501) })).toEqual({
      ok: false,
      problems: [{ field: "bio", message: "Use 500 characters or fewer." }],
    });
  });

  it("lists every problem in field order", () => {
    const checked = checkProfile({
      displayName: " ",
      bio: "x".repeat(501),
      avatarUrl: "http://example.com/me.png",
      savedCities: ["ALGIERS"],
      cities: [],
    });
    expect(checked.ok).toBe(false);
    expect(!checked.ok && checked.problems.map((p) => p.field)).toEqual(["displayName", "bio", "avatarUrl", "cities"]);
  });

  it("asks a Player who had cities to keep at least one", () => {
    expect(checkProfile({ displayName: "Yacine", bio: "", savedCities: ["ALGIERS"], cities: [] })).toEqual({
      ok: false,
      problems: [{ field: "cities", message: "Choose at least one city." }],
    });
  });

  it("lets a Player who hasn't said where they play save the rest", () => {
    const checked = checkProfile({ displayName: "Yacine", bio: "", savedCities: [], cities: [] });
    expect(checked.ok && "cities" in checked.input).toBe(false);
  });

  it("sends empty fields as cleared", () => {
    expect(
      checkProfile({ displayName: " Yacine ", bio: " ", position: "MID", skillLevel: null, avatarUrl: "" }),
    ).toEqual({
      ok: true,
      input: { displayName: "Yacine", bio: null, position: "MID", skillLevel: null, avatarUrl: null },
    });
  });

  it("sends cities only when they changed", () => {
    const same = checkProfile({ displayName: "Yacine", bio: "", savedCities: ["ALGIERS"], cities: ["ALGIERS"] });
    expect(same.ok && "cities" in same.input).toBe(false);
    const more = checkProfile({ displayName: "Yacine", bio: "", savedCities: ["ALGIERS"], cities: ["ALGIERS", "ORAN"] });
    expect(more.ok && more.input).toMatchObject({ cities: ["ALGIERS", "ORAN"] });
  });

  it("sends a location only when it was found or removed", () => {
    const found = checkProfile({ displayName: "Yacine", bio: "", position: null, location: { lat: 36.75, lng: 3.06 } });
    expect(found.ok && found.input).toMatchObject({ lat: 36.75, lng: 3.06 });
    const removed = checkProfile({ displayName: "Yacine", bio: "", location: null });
    expect(removed.ok && removed.input).toMatchObject({ lat: null, lng: null });
    const untouched = checkProfile({ displayName: "Yacine", bio: "" });
    expect(untouched.ok && ("lat" in untouched.input || "lng" in untouched.input)).toBe(false);
  });
});
