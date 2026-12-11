import { describe, expect, it } from "vitest";
import { checkSignIn } from "./signInForm";

describe("checkSignIn", () => {
  it("asks for both fields", () => {
    expect(checkSignIn({ email: "", password: "" })).toEqual({
      ok: false,
      problems: [
        { field: "login-email", message: "Enter your email address." },
        { field: "login-password", message: "Enter your password." },
      ],
    });
  });

  it("explains an email address it can't read", () => {
    expect(checkSignIn({ email: "owner@", password: "x" })).toEqual({
      ok: false,
      problems: [{ field: "login-email", message: "Enter an email address like name@example.com." }],
    });
  });

  it("trims the email address", () => {
    expect(checkSignIn({ email: " owner@footconnect.local ", password: "secret" })).toEqual({
      ok: true,
      input: { email: "owner@footconnect.local", password: "secret" },
    });
  });
});
