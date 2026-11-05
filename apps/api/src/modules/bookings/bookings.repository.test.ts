import { describe, expect, it } from "vitest";
import { isBookingCollisionError } from "./bookings.repository";

describe("isBookingCollisionError", () => {
  it("treats the exclusion-constraint violation as a collision", () => {
    expect(isBookingCollisionError({ code: "23P01", message: "" })).toBe(true);
  });

  it("treats a deadlock between two racing inserts as a collision", () => {
    const err = new Error('PostgresError { code: "40P01", message: "deadlock detected" }');
    expect(isBookingCollisionError(err)).toBe(true);
  });

  it("does not swallow unrelated database errors", () => {
    expect(isBookingCollisionError(new Error('PostgresError { code: "23505" }'))).toBe(false);
  });
});
