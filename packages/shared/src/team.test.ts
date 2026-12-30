import { describe, expect, it } from "vitest";
import { formatTeamCode } from "./team";

describe("formatTeamCode", () => {
  it("splits a Team code in two, as it is shown and shared", () => {
    expect(formatTeamCode("K7M4QX9P")).toBe("K7M4-QX9P");
  });
});
