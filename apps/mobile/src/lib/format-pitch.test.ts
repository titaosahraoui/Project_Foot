import { describe, expect, it } from "vitest";
import { formatPitchSurface } from "./format-pitch";

describe("formatPitchSurface", () => {
  it("names the indoor ground in full", () => {
    expect(formatPitchSurface("INDOOR_PARQUET")).toBe("Indoor parquet");
  });
  it("names grounds in sentence case", () => {
    expect(formatPitchSurface("NATURAL_GRASS")).toBe("Natural grass");
  });
});
