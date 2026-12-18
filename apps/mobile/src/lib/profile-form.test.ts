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
      latitude: "36.7",
      longitude: "",
    });
    expect(checked.ok).toBe(false);
    expect(!checked.ok && checked.problems.map((p) => p.field)).toEqual(["displayName", "bio", "avatarUrl", "longitude"]);
  });

  it("asks for both halves of a location", () => {
    expect(checkProfile({ displayName: "Yacine", bio: "", latitude: "", longitude: "3.05" })).toEqual({
      ok: false,
      problems: [{ field: "latitude", message: "Enter a latitude, or clear the longitude." }],
    });
    expect(checkProfile({ displayName: "Yacine", bio: "", latitude: "99", longitude: "3.05" })).toEqual({
      ok: false,
      problems: [{ field: "latitude", message: "Enter a latitude from -90 to 90." }],
    });
  });

  it("sends empty fields as cleared", () => {
    expect(
      checkProfile({ displayName: " Yacine ", bio: " ", position: "MID", skillLevel: null, avatarUrl: "", latitude: "", longitude: "" }),
    ).toEqual({
      ok: true,
      input: { displayName: "Yacine", bio: null, position: "MID", skillLevel: null, avatarUrl: null, lat: null, lng: null },
    });
  });

  it("sends a location as numbers", () => {
    const checked = checkProfile({ displayName: "Yacine", bio: "", latitude: "36.75", longitude: "3.06" });
    expect(checked.ok && checked.input).toMatchObject({ lat: 36.75, lng: 3.06 });
  });
});
