import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "./prisma";

describe("isUniqueViolation", () => {
  it("returns true for Prisma P2002 error objects", () => {
    expect(isUniqueViolation({ code: "P2002" })).toBe(true);
    expect(isUniqueViolation({ code: "P2002", meta: { target: ["format"] } })).toBe(true);
  });

  it("returns false for other Prisma error codes", () => {
    expect(isUniqueViolation({ code: "P2003" })).toBe(false);
    expect(isUniqueViolation({ code: "P2025" })).toBe(false);
  });

  it("returns false for non-error or non-object values", () => {
    expect(isUniqueViolation(null)).toBe(false);
    expect(isUniqueViolation(undefined)).toBe(false);
    expect(isUniqueViolation("P2002")).toBe(false);
    expect(isUniqueViolation(123)).toBe(false);
    expect(isUniqueViolation(new Error("regular error"))).toBe(false);
  });
});
