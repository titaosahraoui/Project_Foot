import { describe, expect, it } from "vitest";
import { createPitchOwnerSchema } from "./create-pitch-owner.dto";

describe("create Pitch Owner request", () => {
  it("accepts an email and a display name", () => {
    const result = createPitchOwnerSchema.parse({
      email: "owner@arena.dz",
      displayName: "Nadia Owner",
    });

    expect(result).toEqual({ email: "owner@arena.dz", displayName: "Nadia Owner" });
  });

  it("trims the email and the display name", () => {
    const result = createPitchOwnerSchema.parse({
      email: "  owner@arena.dz ",
      displayName: "  Nadia Owner  ",
    });

    expect(result).toEqual({ email: "owner@arena.dz", displayName: "Nadia Owner" });
  });

  it("refuses a malformed email", () => {
    expect(
      createPitchOwnerSchema.safeParse({ email: "not-an-email", displayName: "Nadia" }).success,
    ).toBe(false);
  });

  it("refuses a blank display name", () => {
    expect(
      createPitchOwnerSchema.safeParse({ email: "owner@arena.dz", displayName: "   " }).success,
    ).toBe(false);
  });

  it("refuses fields the admin cannot choose, such as a Role or a password", () => {
    expect(
      createPitchOwnerSchema.safeParse({
        email: "owner@arena.dz",
        displayName: "Nadia",
        roles: ["ADMIN"],
      }).success,
    ).toBe(false);
    expect(
      createPitchOwnerSchema.safeParse({
        email: "owner@arena.dz",
        displayName: "Nadia",
        password: "chosen-by-admin",
      }).success,
    ).toBe(false);
  });
});
