import { describe, expect, it } from "vitest";
import type { GameOption } from "@footconnect/shared";
import { pickDefaultGameOption } from "./default-game-option";

const option = (id: string, format: GameOption["format"], durationMinutes: number, amountMinor: number, isActive = true) =>
  ({ id, pitchId: "p", format, durationMinutes, price: { amountMinor, currency: "DZD" }, isActive, createdAt: "", updatedAt: "" }) as GameOption;

describe("pickDefaultGameOption", () => {
  it("prefers the cheapest 60-minute option for the Format", () => {
    const options = [option("a", "FIVE_A_SIDE", 60, 900), option("b", "FIVE_A_SIDE", 60, 700), option("c", "FIVE_A_SIDE", 90, 100)];
    expect(pickDefaultGameOption(options, "FIVE_A_SIDE")?.id).toBe("b");
  });

  it("falls back to the first matching option, ignoring other Formats and inactive options", () => {
    const options = [option("x", "SEVEN_A_SIDE", 60, 1), option("y", "FIVE_A_SIDE", 90, 5, false), option("z", "FIVE_A_SIDE", 90, 8)];
    expect(pickDefaultGameOption(options, "FIVE_A_SIDE")?.id).toBe("z");
  });

  it("returns undefined when nothing matches", () => {
    expect(pickDefaultGameOption([option("x", "SEVEN_A_SIDE", 60, 1)], "FIVE_A_SIDE")).toBeUndefined();
  });
});
