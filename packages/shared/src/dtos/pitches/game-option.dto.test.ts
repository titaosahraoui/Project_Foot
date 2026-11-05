import { describe, expect, it } from "vitest";
import {
  createGameOptionSchema,
  gameOptionDurationSchema,
  updateGameOptionSchema,
} from "./game-option.dto";

describe("gameOptionDurationSchema", () => {
  it.each([30, 60, 90, 120, 150, 180])("accepts %i minutes", (minutes) => {
    expect(gameOptionDurationSchema.safeParse(minutes).success).toBe(true);
  });

  it.each([0, 15, 45, 210, 60.5])("rejects %s minutes", (minutes) => {
    expect(gameOptionDurationSchema.safeParse(minutes).success).toBe(false);
  });
});

describe("createGameOptionSchema", () => {
  const valid = {
    format: "FIVE_A_SIDE",
    durationMinutes: 60,
    price: { amountMinor: 400000, currency: "DZD" },
  };

  it("accepts a well-formed option", () => {
    expect(createGameOptionSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects an unknown Format", () => {
    expect(
      createGameOptionSchema.safeParse({ ...valid, format: "NINE_A_SIDE" }).success,
    ).toBe(false);
  });

  it("rejects a non-DZD currency", () => {
    expect(
      createGameOptionSchema.safeParse({
        ...valid,
        price: { amountMinor: 1, currency: "EUR" },
      }).success,
    ).toBe(false);
  });
});

describe("updateGameOptionSchema", () => {
  it("accepts a price change", () => {
    expect(
      updateGameOptionSchema.safeParse({ price: { amountMinor: 500000, currency: "DZD" } })
        .success,
    ).toBe(true);
  });

  it("accepts deactivation and reactivation", () => {
    expect(updateGameOptionSchema.safeParse({ isActive: false }).success).toBe(true);
    expect(updateGameOptionSchema.safeParse({ isActive: true }).success).toBe(true);
  });

  it("rejects an empty update", () => {
    expect(updateGameOptionSchema.safeParse({}).success).toBe(false);
  });

  it("rejects changing Format or Duration", () => {
    expect(updateGameOptionSchema.safeParse({ format: "SEVEN_A_SIDE", isActive: true }).success).toBe(false);
    expect(updateGameOptionSchema.safeParse({ durationMinutes: 90, isActive: true }).success).toBe(false);
  });
});
