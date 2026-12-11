import { describe, expect, it } from "vitest";
import { problemFor, summaryTitle } from "./formProblems";

describe("form problems", () => {
  it("titles the summary with the count and what the form does", () => {
    expect(summaryTitle(2, "create this Pitch")).toBe("Fix 2 things to create this Pitch");
    expect(summaryTitle(1, "sign in")).toBe("Fix 1 thing to sign in");
  });

  it("finds the problem for a field", () => {
    const problems = [{ field: "new-pitch-name", message: "Enter a name of at least 2 characters." }];
    expect(problemFor(problems, "new-pitch-name")).toBe("Enter a name of at least 2 characters.");
    expect(problemFor(problems, "new-pitch-city")).toBeUndefined();
  });
});
