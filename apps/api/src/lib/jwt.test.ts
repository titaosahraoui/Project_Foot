import jwt from "jsonwebtoken";
import { describe, expect, it } from "vitest";
import { env } from "../config/env";
import {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "./jwt";

describe("access tokens", () => {
  it("round-trips userId, roles and sessionId", () => {
    const token = signAccessToken({ userId: "u1", roles: ["PLAYER"], sessionId: "session-1" });
    const payload = verifyAccessToken(token);
    expect(payload.userId).toBe("u1");
    expect(payload.roles).toEqual(["PLAYER"]);
    expect(payload.sessionId).toBe("session-1");
  });

  it("throws on a tampered token", () => {
    const token = signAccessToken({ userId: "u1", roles: ["PLAYER"], sessionId: "session-1" });
    expect(() => verifyAccessToken(token + "tampered")).toThrow();
  });

  it("throws when verifying an access token without a session id", () => {
    const tokenWithoutSession = jwt.sign(
      { roles: ["PLAYER"] },
      env.JWT_ACCESS_SECRET,
      { subject: "u1", expiresIn: "15m" },
    );
    expect(() => verifyAccessToken(tokenWithoutSession)).toThrow(/session id/i);
  });
});

describe("refresh tokens", () => {
  it("round-trips userId and jti", () => {
    const token = signRefreshToken("u1", "jti-123");
    const payload = verifyRefreshToken(token);
    expect(payload.userId).toBe("u1");
    expect(payload.jti).toBe("jti-123");
  });

  it("rejects an access token presented as a refresh token", () => {
    const access = signAccessToken({ userId: "u1", roles: ["PLAYER"], sessionId: "s1" });
    expect(() => verifyRefreshToken(access)).toThrow();
  });
});
