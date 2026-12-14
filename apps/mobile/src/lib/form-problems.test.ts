import { describe, expect, it } from "vitest";
import { problemCountAnnouncement, problemFor } from "./form-problems";

describe("problemFor", () => {
  const problems = [
    { field: "email", message: "Enter your email address." },
    { field: "password", message: "Enter your password." },
  ];
  it("returns the message of the field's problem", () => {
    expect(problemFor(problems, "password")).toBe("Enter your password.");
  });
  it("returns nothing for a field without a problem", () => {
    expect(problemFor(problems, "displayName")).toBeUndefined();
  });
});

it("announces how many problems there are", () => {
  expect(problemCountAnnouncement(1)).toBe("1 problem to fix");
  expect(problemCountAnnouncement(3)).toBe("3 problems to fix");
});
