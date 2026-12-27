import { describe, expect, it } from "vitest";
import type { MethodState } from "./external-sign-in";
import { howToConfirm, methodRows, whatIsLeft } from "./my-sign-in-methods";

const mine = (methods: Partial<Parameters<typeof howToConfirm>[0]>) => ({
  password: false,
  google: false,
  apple: false,
  canAddPassword: false,
  ...methods,
});
const states = (apple: MethodState, google: MethodState) => ({ apple, google });

describe("howToConfirm", () => {
  it("asks for the password when there is one", () => {
    expect(howToConfirm(mine({ password: true, apple: true }), states("ready", "ready"))).toBe("password");
  });

  it("otherwise uses a connected method this phone can open", () => {
    expect(howToConfirm(mine({ apple: true, google: true }), states("soon", "ready"))).toBe("google");
    expect(howToConfirm(mine({ google: true }), states("ready", "checking"))).toBe("checking");
    expect(howToConfirm(mine({ google: true }), states("ready", "soon"))).toBeNull();
  });
});

describe("methodRows", () => {
  it("adds what is ready and never removes the last one", () => {
    expect(methodRows(mine({ password: true }), states("ready", "soon"), ["apple", "google"])).toEqual([
      { method: "apple", status: "Not connected", action: "add" },
      { method: "google", status: "Coming soon", action: null },
      { method: "password", status: "Your only way to sign in", action: null },
    ]);
  });

  it("lets a connected Apple account be removed on Android, where it can't be added", () => {
    const rows = (apple: boolean) =>
      methodRows(mine({ password: true, google: true, apple }), states("soon", "ready"), ["google"]).map(
        ({ method, action }) => [method, action],
      );
    expect(rows(true)).toEqual([["apple", "remove"], ["google", "remove"], ["password", "remove"]]);
    expect(rows(false)).toEqual([["google", "remove"], ["password", "remove"]]);
  });

  it("offers a password unless Apple hides the email", () => {
    const password = (canAddPassword: boolean) =>
      methodRows(mine({ apple: true, canAddPassword }), states("ready", "ready"), ["apple"]).at(-1)?.action;
    expect(password(true)).toBe("add");
    expect(password(false)).toBeNull();
  });
});

it("says what is left after a removal", () => {
  expect(whatIsLeft(mine({ password: true, google: true, apple: true }), "apple")).toBe("Google or your password");
});
