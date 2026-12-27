import { describe, expect, it } from "vitest";
import { privacyPolicyUrl } from "./site-links";

describe("privacyPolicyUrl", () => {
  it("points to the English policy, with or without a trailing slash", () => {
    expect(privacyPolicyUrl("https://footconnect.example")).toBe("https://footconnect.example/en/privacy");
    expect(privacyPolicyUrl("https://footconnect.example/")).toBe("https://footconnect.example/en/privacy");
  });

  it("is nothing without a site address, so no dead link shows", () => {
    expect(privacyPolicyUrl(undefined)).toBeNull();
    expect(privacyPolicyUrl(" ")).toBeNull();
  });
});
