import { describe, expect, it } from "vitest";
import { pageScrollTarget } from "./pageScroll";

const panel = { scrollTop: 500, clientHeight: 600, scrollHeight: 2000 };
const press = (key: string, shiftKey = false) => pageScrollTarget({ key, shiftKey }, panel);

describe("pageScrollTarget", () => {
  it.each([
    ["PageDown", false, 1040],
    [" ", false, 1040],
    ["PageUp", false, 0],
    [" ", true, 0],
    ["End", false, 1400],
    ["Home", false, 0],
    ["ArrowDown", false, 540],
    ["ArrowUp", false, 460],
  ])("%j (shift: %s) moves the panel to %i", (key, shiftKey, target) => {
    expect(press(key, shiftKey)).toBe(target);
  });

  it("stops at the end of the page", () => {
    expect(pageScrollTarget({ key: "PageDown", shiftKey: false }, { ...panel, scrollTop: 1300 })).toBe(1400);
  });

  it("ignores keys that do not scroll", () => {
    expect(press("a")).toBeNull();
  });
});
