import { describe, expect, it } from "vitest";
import { authUserSchema, registerSchema } from "./auth";
import { inviteSchema } from "./team";
import {
  createPitchOwnerSchema,
  formatPlayerCode,
  playerCodeSchema,
  playerPositionSchema,
  updateProfileSchema,
} from "./user";

const authUser = {
  id: "a3e71937-c162-4b16-a6c1-46272efd45f4",
  email: "player@example.com",
  displayName: "Player One",
  roles: ["PLAYER"],
  mustChangePassword: false,
  skillLevel: "INTERMEDIATE",
  position: "MID",
  lat: 36.7538,
  lng: 3.0588,
  bio: null,
  avatarUrl: "https://example.com/avatar.png",
  cities: ["ALGIERS"],
  playerCode: "K7M4QX",
  createdAt: "2026-08-12T12:00:00.000Z",
} as const;

describe("playerPositionSchema", () => {
  it.each(["GK", "DEF", "MID", "FWD", "FLEX"])(
    "accepts the canonical %s position",
    (position) => {
      expect(playerPositionSchema.parse(position)).toBe(position);
    },
  );

  it("rejects free-form positions", () => {
    expect(playerPositionSchema.safeParse("ST").success).toBe(false);
  });
});

describe("Player code", () => {
  it.each(["K7M4QX", "K7M-4QX", " k7m-4qx ", "k7m 4qx"])("reads %j as one code", (typed) => {
    expect(playerCodeSchema.parse(typed)).toBe("K7M4QX");
  });

  it.each(["", "K7M4Q", "K7M4QXA", "K0M4QX", "KIM4QX"])("refuses %j", (typed) => {
    expect(playerCodeSchema.safeParse(typed).success).toBe(false);
  });

  it("is shown in two halves", () => {
    expect(formatPlayerCode("K7M4QX")).toBe("K7M-4QX");
  });

  it("invites by email, as installed apps do, or by code", () => {
    expect(inviteSchema.parse({ email: "a@b.dz" })).toEqual({ email: "a@b.dz" });
    expect(inviteSchema.parse({ playerCode: "k7m-4qx" })).toEqual({ playerCode: "K7M4QX" });
    expect(inviteSchema.safeParse({}).success).toBe(false);
  });
});

describe("updateProfileSchema", () => {
  it("takes the Player's cities, and works without them as today's app does", () => {
    expect(updateProfileSchema.parse({ cities: ["ALGIERS", "ORAN"] })).toEqual({
      cities: ["ALGIERS", "ORAN"],
    });
    expect(updateProfileSchema.parse({ bio: "Hi" })).toEqual({ bio: "Hi" });
    expect(updateProfileSchema.safeParse({ cities: [] }).success).toBe(false);
  });

  it("trims display names before enforcing their bounds", () => {
    expect(updateProfileSchema.parse({ displayName: "  Amina  " })).toEqual({
      displayName: "Amina",
    });
    expect(updateProfileSchema.safeParse({ displayName: "   " }).success).toBe(
      false,
    );
    expect(
      updateProfileSchema.safeParse({ displayName: ` ${"a".repeat(51)} ` })
        .success,
    ).toBe(false);
  });

  it("requires an HTTPS avatar URL", () => {
    expect(
      updateProfileSchema.safeParse({ avatarUrl: "http://example.com/a.png" })
        .success,
    ).toBe(false);
    expect(
      updateProfileSchema.safeParse({ avatarUrl: "https://example.com/a.png" })
        .success,
    ).toBe(true);
  });

  it("requires latitude and longitude to be updated together", () => {
    expect(updateProfileSchema.safeParse({ lat: 36.75 }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ lng: 3.05 }).success).toBe(false);
    expect(updateProfileSchema.safeParse({ lat: 36.75, lng: 3.05 }).success).toBe(
      true,
    );
  });

  it("enforces coordinate bounds", () => {
    expect(updateProfileSchema.safeParse({ lat: 91, lng: 3.05 }).success).toBe(
      false,
    );
    expect(updateProfileSchema.safeParse({ lat: -91, lng: 3.05 }).success).toBe(
      false,
    );
    expect(updateProfileSchema.safeParse({ lat: 36.75, lng: 181 }).success).toBe(
      false,
    );
    expect(updateProfileSchema.safeParse({ lat: 36.75, lng: -181 }).success).toBe(
      false,
    );
  });

  it("enforces bio maximum length of 500 characters", () => {
    expect(updateProfileSchema.safeParse({ bio: "a".repeat(500) }).success).toBe(
      true,
    );
    expect(updateProfileSchema.safeParse({ bio: "a".repeat(501) }).success).toBe(
      false,
    );
  });

  it("supports explicit null clearing for nullable profile fields", () => {
    expect(
      updateProfileSchema.parse({
        position: null,
        skillLevel: null,
        bio: null,
        avatarUrl: null,
        lat: null,
        lng: null,
      }),
    ).toEqual({
      position: null,
      skillLevel: null,
      bio: null,
      avatarUrl: null,
      lat: null,
      lng: null,
    });
  });
});

describe("canonical auth profile contracts", () => {
  it("applies trimmed display names during registration", () => {
    expect(
      registerSchema.parse({
        email: "player@example.com",
        password: "password123",
        displayName: "  Amina  ",
      }).displayName,
    ).toBe("Amina");
  });

  it("rejects non-canonical AuthUser profile fields", () => {
    expect(authUserSchema.safeParse({ ...authUser, position: "ST" }).success).toBe(
      false,
    );
    expect(
      authUserSchema.safeParse({
        ...authUser,
        avatarUrl: "http://example.com/avatar.png",
      }).success,
    ).toBe(false);
    expect(
      authUserSchema.safeParse({ ...authUser, lat: 36.75, lng: null }).success,
    ).toBe(false);
    expect(
      authUserSchema.safeParse({ ...authUser, lat: null, lng: 3.05 }).success,
    ).toBe(false);
  });
});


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
