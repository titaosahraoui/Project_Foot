import { describe, expect, it } from "vitest";
import { saveProblem } from "./save-problem";

describe("saveProblem", () => {
  it("passes on why the API refused, such as a city that closed", () => {
    expect(saveProblem(Object.assign(new Error("Oran isn't open yet."), { status: 422 }))).toBe("Oran isn't open yet.");
  });

  it("keeps any other failure's details away from the Player", () => {
    const words = "Your changes are still here. Try again.";
    expect(saveProblem(Object.assign(new Error("Internal error"), { status: 500 }))).toBe(words);
    expect(saveProblem(new TypeError("Network request failed"))).toBe(words);
  });
});
