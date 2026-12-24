import { DIVISIONS } from "@footconnect/shared";
import { colors } from "@footconnect/ui";
import { describe, expect, it } from "vitest";
import { divisionMark } from "./division-mark";
import { looksLime } from "./looks-lime";

const marks = DIVISIONS.map((d) => divisionMark(d.level));

describe("divisionMark", () => {
  it("gives every Division its own shape, so colour is never the only cue", () => {
    const shapes = new Set(marks.map((m) => `${m.chevrons} ${m.plate}`));
    expect(shapes.size).toBe(6);
  });

  it("adds a chevron per Division, then starts again on a solid plate", () => {
    expect(divisionMark(1)).toMatchObject({ chevrons: 1, plate: false });
    expect(divisionMark(3)).toMatchObject({ chevrons: 3, plate: false });
    expect(divisionMark(4)).toMatchObject({ chevrons: 1, plate: true });
    expect(divisionMark(6)).toMatchObject({ chevrons: 3, plate: true });
  });

  it("is never lime, which is kept for the one primary action", () => {
    expect(looksLime(colors.brand)).toBe(true);
    for (const mark of marks) expect(looksLime(mark.color)).toBe(false);
  });
});
