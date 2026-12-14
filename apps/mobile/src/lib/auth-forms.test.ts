import { describe, expect, it } from "vitest";
import { checkRegister, checkSignIn, displayNameProblem } from "./auth-forms";

describe("checkSignIn", () => {
  it("names every empty field at once", () => {
    expect(checkSignIn({ email: "", password: "" })).toEqual({
      ok: false,
      problems: [
        { field: "email", message: "Enter your email address." },
        { field: "password", message: "Enter your password." },
      ],
    });
  });
  it("explains an email it can't read", () => {
    expect(checkSignIn({ email: "yacine@", password: "x" })).toEqual({
      ok: false,
      problems: [{ field: "email", message: "Enter an email address like name@example.com." }],
    });
  });
  it("trims and lowercases the email it sends", () => {
    expect(checkSignIn({ email: " Captain.A@FootConnect.local ", password: "secret" })).toEqual({
      ok: true,
      input: { email: "captain.a@footconnect.local", password: "secret" },
    });
  });
});

describe("checkRegister", () => {
  it("asks for at least 8 characters", () => {
    expect(checkRegister({ displayName: "Yacine", email: "y@example.com", password: "short" })).toEqual({
      ok: false,
      problems: [{ field: "password", message: "Use at least 8 characters." }],
    });
  });
  it("lists the problems in the order of the fields", () => {
    const check = checkRegister({ displayName: " ", email: "", password: "" });
    expect(check.ok === false && check.problems).toEqual([
      { field: "displayName", message: "Enter your name." },
      { field: "email", message: "Enter your email address." },
      { field: "password", message: "Use at least 8 characters." },
    ]);
  });
  it("keeps names to 50 characters", () => {
    const check = checkRegister({ displayName: "x".repeat(51), email: "y@example.com", password: "long enough" });
    expect(check.ok === false && check.problems).toEqual([
      { field: "displayName", message: "Use 50 characters or fewer." },
    ]);
  });
});

describe("checkRegister password length", () => {
  it("keeps passwords to 100 characters", () => {
    const check = checkRegister({ displayName: "Yacine", email: "y@example.com", password: "x".repeat(101) });
    expect(check.ok === false && check.problems).toEqual([
      { field: "password", message: "Use 100 characters or fewer." },
    ]);
  });
  it("accepts 100 characters", () => {
    expect(checkRegister({ displayName: "Yacine", email: "y@example.com", password: "x".repeat(100) }).ok).toBe(true);
  });
});

describe("displayNameProblem", () => {
  it("accepts a name of 1 to 50 characters once trimmed", () => {
    expect(displayNameProblem(" Yacine ")).toBeUndefined();
    expect(displayNameProblem("x".repeat(50))).toBeUndefined();
    expect(displayNameProblem(" " + "x".repeat(50))).toBeUndefined();
  });
  it("asks for a name when it is empty or only spaces", () => {
    expect(displayNameProblem("")).toBe("Enter your name.");
    expect(displayNameProblem("   ")).toBe("Enter your name.");
  });
  it("rejects 51 characters", () => {
    expect(displayNameProblem("x".repeat(51))).toBe("Use 50 characters or fewer.");
  });
});
