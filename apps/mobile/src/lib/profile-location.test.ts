import { describe, expect, it } from "vitest";
import { describeLocation } from "./profile-location";

describe("describeLocation", () => {
  it("names the Algiers area for coordinates inside the pilot radius", () => {
    expect(describeLocation(36.75, 3.05)).toBe("Algiers area");
    expect(describeLocation(36.7, 3.2)).toBe("Algiers area");
  });

  it("says outside the pilot for far coordinates", () => {
    expect(describeLocation(35.7, -0.63)).toBe("Outside the Algiers pilot area");
  });

  it("returns null when no location is set", () => {
    expect(describeLocation(null, null)).toBeNull();
    expect(describeLocation(36.7, undefined)).toBeNull();
  });
});
