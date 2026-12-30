import type { AuthUser } from "@footconnect/shared";
import { describe, expect, it } from "vitest";
import { adminGate, afterSignIn, pitchOwnerGate, sessionGate } from "./gates";

function user(overrides: Partial<AuthUser> = {}): AuthUser {
  return { id: "u1", roles: ["PITCH_OWNER"], mustChangePassword: false, ...overrides } as AuthUser;
}

describe("sessionGate", () => {
  it("sends someone with no session to sign in, remembering where they were going", () => {
    expect(sessionGate(null, "/schedule?day=2026-12-06")).toEqual({
      to: "/login",
      search: { redirect: "/schedule?day=2026-12-06" },
    });
  });

  it("does not remember the home page", () => {
    expect(sessionGate(null, "/")).toEqual({ to: "/login", search: {} });
  });

  it("sends an account on a temporary password to change it first", () => {
    expect(sessionGate(user({ mustChangePassword: true }), "/pitches")).toEqual({
      to: "/change-password",
    });
  });

  it("lets an account on a temporary password stay on the change-password page", () => {
    expect(sessionGate(user({ mustChangePassword: true }), "/change-password")).toBeNull();
  });

  it("lets a signed-in account through", () => {
    expect(sessionGate(user(), "/pitches")).toBeNull();
  });
});

describe("adminGate", () => {
  it("lets an Admin into the Admin area", () => {
    expect(adminGate(user({ roles: ["ADMIN"] }))).toBeNull();
  });

  it("sends a Pitch Owner back home", () => {
    expect(adminGate(user({ roles: ["PITCH_OWNER"] }))).toEqual({ to: "/" });
  });
});

describe("pitchOwnerGate", () => {
  it("lets a Pitch Owner see their Insights, and sends an Admin home", () => {
    expect(pitchOwnerGate(user({ roles: ["PITCH_OWNER"] }))).toBeNull();
    expect(pitchOwnerGate(user({ roles: ["ADMIN"] }))).toEqual({ to: "/" });
  });
});

describe("afterSignIn", () => {
  it("returns to the page the user was sent from", () => {
    expect(afterSignIn("/pitches/abc")).toBe("/pitches/abc");
  });

  it("goes home without a redirect", () => {
    expect(afterSignIn(undefined)).toBe("/");
  });

  it("refuses anything that is not a path inside the app", () => {
    expect(afterSignIn("https://evil.example")).toBe("/");
    expect(afterSignIn("//evil.example")).toBe("/");
    expect(afterSignIn("pitches")).toBe("/");
  });
});
