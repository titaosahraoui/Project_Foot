import { describe, expect, it } from "vitest";
import { colors } from "@footconnect/ui";
import { buildCssVariables, buildRootCss, cubicBezier, fluid } from "./cssVars";

/** Evaluates a `clamp(min, a px + b vw, max)` produced by `fluid` at a viewport width. */
function evaluate(clamp: string, viewport: number): number {
  const match = /^clamp\(([\d.-]+)px, ([\d.-]+)px \+ ([\d.-]+)vw, ([\d.-]+)px\)$/.exec(clamp);
  if (!match) throw new Error(`Unexpected clamp: ${clamp}`);
  const [min, intercept, slope, max] = match.slice(1).map(Number) as [
    number,
    number,
    number,
    number,
  ];
  return Math.min(max, Math.max(min, intercept + (slope * viewport) / 100));
}

describe("fluid", () => {
  const size = fluid({ min: 60, max: 168 }, 360, 1440);

  it("hits the minimum at the narrowest viewport and the maximum at the widest", () => {
    expect(evaluate(size, 360)).toBeCloseTo(60, 1);
    expect(evaluate(size, 1440)).toBeCloseTo(168, 1);
  });

  it("grows linearly in between", () => {
    expect(evaluate(size, 900)).toBeCloseTo(114, 1);
  });

  it("holds steady outside the range", () => {
    expect(evaluate(size, 320)).toBe(60);
    expect(evaluate(size, 2560)).toBe(168);
  });
});

describe("cubicBezier", () => {
  it("formats control points for CSS", () => {
    expect(cubicBezier([0.16, 1, 0.3, 1])).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
  });
});

describe("buildCssVariables", () => {
  it("takes the brand colour from the shared tokens", () => {
    expect(buildCssVariables()["--brand"]).toBe(colors.brand);
  });

  it("produces one :root rule containing every variable", () => {
    const css = buildRootCss();
    expect(css.startsWith(":root{")).toBe(true);
    for (const name of Object.keys(buildCssVariables())) {
      expect(css).toContain(`${name}:`);
    }
  });
});
